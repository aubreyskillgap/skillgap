import { Injectable, BadRequestException, NotFoundException, ForbiddenException, ConflictException, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateContestDto, SettleContestDto, AcceptContestDto, DeclineContestDto, UpdateContestDto } from './dto';
import { Prisma } from '@skillgap/prisma';
import { BlocksService } from '../blocks/blocks.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MailService } from '../mail/mail.service';
import { paginate } from '../../common/utils/paginator';
import { MediaService } from '../media/media.service';
import { EventsGateway } from '../events/events.gateway';
import * as fs from 'fs/promises';
import { formatCurrency } from '../../common/utils/currency';
import { SystemSettingsService } from '../system-settings/system-settings.service';

@Injectable()
export class ContestsService {
  private readonly logger = new Logger(ContestsService.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private mailService: MailService,
    private mediaService: MediaService,
    private eventsGateway: EventsGateway,
    private eventEmitter: EventEmitter2,
    private blocksService: BlocksService,
    private systemSettingsService: SystemSettingsService,
  ) {}

  /**
   * CNT-01 / D-16: serialize accepted participants only.
   *
   * Pending `ContestParticipant` rows are retained as the persisted invite
   * record — they drive `acceptContest` authorization and the invite
   * notification loop — but must never be reported as players. This read-time
   * filter makes `participants.length` the real accepted-member count for both
   * new and historical contests without deleting or mutating any row.
   *
   * The field stays an array (no envelope/type change); only its content
   * narrows to accepted members. Objects without a `participants` array pass
   * through untouched.
   */
  private withAcceptedParticipants<
    T extends { participants?: Array<{ status: string }> | null },
  >(contest: T): T {
    if (!contest || !Array.isArray(contest.participants)) {
      return contest;
    }
    return {
      ...contest,
      participants: contest.participants.filter((p) => p.status === 'accepted'),
    } as T;
  }

  /**
   * D-07 / SHARE-01: assemble the canonical share link server-side so web and
   * mobile render one URL the server owns and never drift.
   *
   * The path segment is hardcoded PLURAL (`/contests/`, D-03 — a one-way door);
   * the base comes from `WEBSITE_URL` and is trailing-slash-guarded. Only the
   * immutable contest id is interpolated (T-06-02).
   */
  private shareUrlFor(contestId: string): string {
    const base = (process.env.WEBSITE_URL || 'https://skillgap.co').replace(
      /\/+$/,
      '',
    );
    return `${base}/contests/${contestId}`;
  }

  /**
   * Compose the accepted-participants read filter with the additive `shareUrl`
   * field. Applied at EVERY contest return site (arena list, detail,
   * my-contests, and the create/accept/update responses) so the client can
   * share any contest it receives (D-04/D-07, RESEARCH Pitfall 5).
   */
  private serializeContest<
    T extends { id: string; participants?: Array<{ status: string }> | null },
  >(contest: T) {
    return {
      ...this.withAcceptedParticipants(contest),
      shareUrl: this.shareUrlFor(contest.id),
    };
  }

  /**
   * Create a new contest with escrow mechanism.
   * Deducts stake from host's balance and holds it in escrow.
   */
  async createContest(hostId: string, dto: CreateContestDto) {
    const { opponentId, opponentIds, game, categoryId, stake, description, isGroup, isTeamBased, teams, isOnline, isOpen, hashtags, refereeTag } = dto;

    const settings = await this.systemSettingsService.getSettings();

    // Enforce minimum stake
    if (stake < settings.minStake) {
      throw new BadRequestException(`Minimum stake amount is ${formatCurrency(settings.minStake)}`);
    }

    if (hostId === opponentId || (opponentIds && opponentIds.includes(hostId))) {
      throw new BadRequestException('You cannot create a contest with yourself');
    }

    // Validate host exists and has sufficient funds
    const host = await this.prisma.user.findUnique({ where: { id: hostId } });
    if (!host) {
      throw new NotFoundException('Host not found');
    }
    if ((host.balance || 0) < stake) {
      throw new BadRequestException('Insufficient wallet funds');
    }

    // Fetch category to check isTeamBased
    let category: any = null;
    if (categoryId) {
      category = await this.prisma.category.findUnique({ where: { id: categoryId } });
      if (!category) {
        throw new NotFoundException('Category not found');
      }
    }

    const teamBased = isTeamBased || category?.isTeamBased;

    // Collect all invited opponent IDs
    const allOpponentIds = new Set<string>();
    if (opponentId) allOpponentIds.add(opponentId);
    if (opponentIds) opponentIds.forEach(id => allOpponentIds.add(id));

    // For team-based contests, validate team structure
    if (teamBased) {
      if (!teams || teams.length !== 2) {
        throw new BadRequestException('Team-based contests require exactly 2 teams');
      }

      for (const team of teams) {
        if (team.memberIds.length < 2) {
          throw new BadRequestException('Each team must have at least 2 members');
        }
        team.memberIds.forEach(id => allOpponentIds.add(id));
      }

      if (teams[0].memberIds.length !== teams[1].memberIds.length) {
        throw new BadRequestException('Teams must have equal number of members');
      }

      // Ensure host is in Team A (first team)
      if (!teams[0].memberIds.includes(hostId)) {
        teams[0].memberIds.unshift(hostId);
      }
      
      // Host should not be in Team B
      if (teams[1].memberIds.includes(hostId)) {
        throw new BadRequestException('Host cannot be in both teams');
      }
    }

    // Validate all participants and host have strictly 'user' role
    const allParticipantIds = new Set(allOpponentIds);
    allParticipantIds.add(hostId);

    const usersWithRoles = await this.prisma.user.findMany({
      where: { id: { in: Array.from(allParticipantIds) } },
      include: { roles: { include: { role: true } } },
    });

    for (const user of usersWithRoles) {
      const userRoles = user.roles.map((ur) => ur.role.name);
      if (userRoles.length !== 1 || userRoles[0] !== 'user') {
        const roleType = user.id === hostId ? 'Host' : 'Opponent';
        throw new ForbiddenException(`${roleType} must have strictly player accounts (no admin roles)`);
      }
    }

    // Ensure all opponents were found (handling cases where findMany might not return all if IDs are invalid)
    if (usersWithRoles.length < allParticipantIds.size) {
      const foundIds = new Set(usersWithRoles.map(u => u.id));
      for (const id of allParticipantIds) {
        if (!foundIds.has(id)) {
          throw new NotFoundException(`User with ID ${id} not found`);
        }
      }
    }

    // Lookup referee by tag if provided and check role
    let refereeId: string | undefined;
    if (refereeTag) {
      const referee = await this.prisma.user.findFirst({
        where: { username: refereeTag.replace('@', '') },
        include: { roles: { include: { role: true } } },
      });
      if (referee) {
        const refereeRoles = referee.roles.map((ur) => ur.role.name);
        if (refereeRoles.length !== 1 || refereeRoles[0] !== 'user') {
          throw new ForbiddenException('Referee must be a player account (no admin roles)');
        }
        refereeId = referee.id;
      }
    }

    // Determine if this is an open contest
    const openContest = isOpen || allOpponentIds.size === 0;

    // Use transaction for atomic escrow operation
    return this.prisma.$transaction(async (tx) => {
      // 1. Deduct stake from host's balance (escrow)
      await tx.user.update({
        where: { id: hostId },
        data: { balance: { decrement: stake } },
      });

      // 2. Create the contest
      const contest = await tx.contest.create({
        data: {
          host: { connect: { id: hostId } },
          stake,
          escrowTotal: stake,
          description,
          isGroup: isGroup ?? teamBased ?? false,
          isTeamBased: teamBased ?? false,
          isOnline: isOnline ?? true,
          isOpen: openContest,
          hashtags: hashtags ?? [],
          state: 'pending',
          game: game ?? undefined,
          pendingRefereeEmail: !refereeId ? dto.refereeEmail : undefined,
          refereeStatus: (refereeId || dto.refereeEmail) ? 'pending' : null,
          ...(opponentId && { opponent: { connect: { id: opponentId } } }),
          ...(categoryId && { category: { connect: { id: categoryId } } }),
          ...(refereeId && { referee: { connect: { id: refereeId } } }),
        },
        include: {
          host: true,
          opponent: true,
          category: true,
          referee: true,
        },
      });

      // 3. Create teams and participants
      const participantCreates: Prisma.ContestParticipantCreateManyInput[] = [];

      if (teamBased) {
        for (let i = 0; i < teams.length; i++) {
          const teamDto = teams[i];
          const isHostTeam = i === 0;

          const team = await tx.contestTeam.create({
            data: {
              contestId: contest.id,
              teamName: teamDto.name || (isHostTeam ? 'Team A' : 'Team B'),
              teamIndex: i,
              captainId: teamDto.captainId || (isHostTeam ? hostId : null),
            },
          });

          teamDto.memberIds.forEach((mId) => {
            participantCreates.push({
              contestId: contest.id,
              userId: mId,
              teamId: team.id,
              stakeHeld: mId === hostId ? stake : 0,
              status: mId === hostId ? 'accepted' : 'pending',
            });
          });
        }
      } else {
        participantCreates.push({
          contestId: contest.id,
          userId: hostId,
          stakeHeld: stake,
          status: 'accepted',
        });
        Array.from(allOpponentIds).forEach((invId) => {
          if (invId !== hostId) {
            participantCreates.push({
              contestId: contest.id,
              userId: invId,
              stakeHeld: 0,
              status: 'pending',
            });
          }
        });
      }

      await tx.contestParticipant.createMany({
        data: participantCreates,
      });

      // Fetch participants with user info for response and notifications
      const participants = await tx.contestParticipant.findMany({
        where: { contestId: contest.id },
        include: { user: true },
      });

      const contestWithParticipants = { ...contest, participants };

      // 4. Create escrow transaction record
      await tx.transaction.create({
        data: {
          senderId: hostId,
          receiverId: hostId, // Self-transfer to escrow
          amount: stake,
          type: 'escrow_hold',
          status: 'success',
          reference: `escrow_create_${contest.id}`,
          metadata: {
            action: 'STARTED_CONTEST',
            contestId: contest.id,
            game: contest.game,
            category: contest.category?.name,
          },
        },
      });

      // 5. Send notifications (outside transaction for non-blocking)
      // We queue these after the transaction commits
      return contestWithParticipants;
    }, { timeout: 15000 }).then(async (contest) => {
      // 1. Notify Participants
      for (const participant of contest.participants) {
        // Skip the host
        if (participant.userId === contest.hostId) continue;
        
        const participantUser = participant.user;
        if (!participantUser) continue;

        await this.notificationsService.create(participantUser.id, {
          header: 'Contest Request',
          info: `@${contest.host.username} just challenged your skill in ${contest.category?.name || 'a contest'} with ${formatCurrency(contest.stake)} as a staking prize.`,
          type: 'contest_invite',
          contestId: contest.id,
        });

        await this.mailService.queueMail({
          to: participantUser.email,
          subject: "You've Been Challenged on SkillGap!",
          templateName: 'contest-invite',
          context: {
            hostUsername: contest.host.username,
            categoryName: contest.category?.name || 'General',
            stake: contest.stake.toLocaleString(),
            description: contest.description,
            contestId: contest.id,
            currentYear: new Date().getFullYear(),
          },
        });
      }

      // 2. Notify Referee
      const refereeEmail = dto.refereeEmail;
      const refereeTarget = contest.referee?.email || refereeEmail;

      if (refereeTarget) {
        if (contest.referee) {
          await this.notificationsService.create(contest.referee.id, {
            header: 'Referee Request',
            info: `@${contest.host.username} wants you to referee their contest in ${contest.category?.name || 'a contest'} with ${formatCurrency(contest.stake)} stake.`,
            type: 'referee_invite',
            contestId: contest.id,
          });
        }

        // Email invite (to registered user or external email)
        await this.mailService.queueMail({
          to: refereeTarget,
          subject: 'Referee Invitation on SkillGap',
          templateName: 'contest-invite',
          context: {
            hostUsername: contest.host.username,
            categoryName: contest.category?.name || 'General',
            stake: contest.stake.toLocaleString(),
            description: contest.description,
            contestId: contest.id,
            isReferee: true,
            currentYear: new Date().getFullYear(),
          },
        });
      }

      return this.serializeContest(contest);
    });
  }

  async updateContest(contestId: string, hostId: string, dto: UpdateContestDto) {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      include: { participants: true },
    });

    if (!contest) {
      throw new NotFoundException('Contest not found');
    }

    if (contest.hostId !== hostId) {
      throw new ForbiddenException('Only the host can update the contest');
    }

    // Check if any participant (other than host) has accepted
    const anyAccepted = contest.participants.some(
      (p) => p.userId !== hostId && p.status === 'accepted',
    );
    if (anyAccepted) {
      throw new BadRequestException(
        'Cannot update contest after a participant has accepted',
      );
    }

    // Validate new opponents/referees if provided
    const newParticipantIds = new Set<string>();
    if (dto.opponentId) newParticipantIds.add(dto.opponentId);
    if (dto.opponentIds) dto.opponentIds.forEach(id => newParticipantIds.add(id));

    if (newParticipantIds.size > 0) {
      const usersWithRoles = await this.prisma.user.findMany({
        where: { id: { in: Array.from(newParticipantIds) } },
        include: { roles: { include: { role: true } } },
      });

      for (const user of usersWithRoles) {
        const userRoles = user.roles.map((ur) => ur.role.name);
        if (userRoles.length !== 1 || userRoles[0] !== 'user') {
          throw new ForbiddenException('Opponents must have strictly player accounts (no admin roles)');
        }
      }
    }

    if (dto.refereeTag) {
      const referee = await this.prisma.user.findFirst({
        where: { username: dto.refereeTag.replace('@', '') },
        include: { roles: { include: { role: true } } },
      });
      if (referee) {
        const refereeRoles = referee.roles.map((ur) => ur.role.name);
        if (refereeRoles.length !== 1 || refereeRoles[0] !== 'user') {
          throw new ForbiddenException('Referee must be a player account (no admin roles)');
        }
      }
    }


    const { stake, categoryId, opponentId, opponentIds, refereeTag, refereeEmail, ...otherFields } = dto;

    // Handle referee lookup if tag provided and role check
    let refereeId: string | undefined;
    if (refereeTag) {
      const referee = await this.prisma.user.findFirst({
        where: { username: refereeTag.replace('@', '') },
        include: { roles: { include: { role: true } } },
      });
      if (referee) {
        const refereeRoles = referee.roles.map((ur) => ur.role.name);
        if (refereeRoles.length !== 1 || refereeRoles[0] !== 'user') {
          throw new ForbiddenException('Referee must be a player account (no admin roles)');
        }
        refereeId = referee.id;
      }
    }

    const updateData: Prisma.ContestUpdateInput = {
      ...otherFields,
      ...(stake !== undefined && { stake, escrowTotal: stake }),
      ...(categoryId && { category: { connect: { id: categoryId } } }),
      ...(refereeId && { referee: { connect: { id: refereeId } } }),
      ...(refereeEmail !== undefined && { pendingRefereeEmail: refereeEmail }),
    };

    // Handle opponentId specifically
    if (opponentId) {
      updateData.opponent = { connect: { id: opponentId } };
    } else if (opponentId === null) {
       updateData.opponent = { disconnect: true };
    }

    const updatedContest = await this.prisma.$transaction(async (tx) => {
      // 1. Handle stake change (refund old, deduct new)
      if (stake !== undefined && stake !== contest.stake) {
        // Enforce minimum stake
        const settings = await this.systemSettingsService.getSettings();
        if (stake < settings.minStake) {
          throw new BadRequestException(`Minimum stake amount is ${formatCurrency(settings.minStake)}`);
        }
        // Refund old stake to host
        await tx.user.update({
          where: { id: hostId },
          data: { balance: { increment: contest.stake } },
        });

        // Deduct new stake from host
        const host = await tx.user.findUnique({ where: { id: hostId } });
        if (!host || (host.balance || 0) < stake) {
          throw new BadRequestException('Insufficient wallet funds for new stake');
        }

        await tx.user.update({
          where: { id: hostId },
          data: { balance: { decrement: stake } },
        });

        // Update host's participant record
        const hostParticipant = contest.participants.find(p => p.userId === hostId);
        if (hostParticipant) {
          await tx.contestParticipant.update({
            where: { id: hostParticipant.id },
            data: { stakeHeld: stake },
          });
        }

        // Create transaction records
        await tx.transaction.create({
          data: {
            senderId: hostId,
            receiverId: hostId,
            amount: contest.stake,
            type: 'escrow_refund',
            status: 'success',
            reference: `escrow_update_refund_${contestId}`,
          },
        });

        await tx.transaction.create({
          data: {
            senderId: hostId,
            receiverId: hostId,
            amount: stake,
            type: 'escrow_hold',
            status: 'success',
            reference: `escrow_update_hold_${contestId}`,
          },
        });
      }

      // 2. Update the contest
      return tx.contest.update({
        where: { id: contestId },
        data: updateData,
        include: {
          host: true,
          opponent: true,
          category: true,
          referee: true,
          participants: {
            include: { user: true },
          },
        },
      });
    }, { timeout: 15000 });

    return this.serializeContest(updatedContest);
  }

  /**
   * Accept a contest invitation.
   * Deducts stake from acceptor's balance and adds to escrow.
   */
  async acceptContest(contestId: string, userId: string, dto: AcceptContestDto) {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      include: { participants: true, category: true },
    });

    if (!contest) {
      throw new NotFoundException('Contest not found');
    }

    // Participation Guard: Block check
    const blockedIds = await this.blocksService.getMutualBlockIds(userId);
    if (blockedIds.includes(contest.hostId)) {
      throw new ForbiddenException('You cannot join a contest hosted by a blocked user');
    }

    const canJoin = contest.state === 'pending';
    if (!canJoin) {
      throw new BadRequestException('Contest is no longer accepting participants');
    }

    if (contest.hostId === userId) {
      throw new BadRequestException('You cannot accept your own contest');
    }

    // Check if user is the invited opponent (direct challenge) or if it's open
    const isInvited =
      contest.isOpen ||
      contest.opponentId === userId ||
      contest.participants.some((p) => p.userId === userId);

    if (!isInvited) {
      throw new ForbiddenException('You are not invited to this contest');
    }

    // Check if already a participant
    const existingParticipant = contest.participants.find((p) => p.userId === userId);
    if (existingParticipant && existingParticipant.status === 'accepted') {
      throw new BadRequestException('You have already accepted this contest');
    }

    // Check user's balance and role
    const user = await this.prisma.user.findUnique({ 
      where: { id: userId },
      include: { roles: { include: { role: true } } },
    });

    if (user) {
      const userRoles = user.roles.map((ur) => ur.role.name);
      if (userRoles.length !== 1 || userRoles[0] !== 'user') {
        throw new ForbiddenException('Only players can join contests');
      }
    }
    if (!user || (user.balance || 0) < contest.stake) {
      throw new BadRequestException('Insufficient wallet funds');
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Deduct stake from user's balance
      await tx.user.update({
        where: { id: userId },
        data: { balance: { decrement: contest.stake } },
      });

      // 2. Update or create participant record
      let participant: any;
      if (existingParticipant) {
        participant = await tx.contestParticipant.update({
          where: { id: existingParticipant.id },
          data: { status: 'accepted', stakeHeld: contest.stake },
          include: { team: true },
        });
      } else {
        participant = await tx.contestParticipant.create({
          data: {
            contestId: contest.id,
            userId,
            stakeHeld: contest.stake,
            status: 'accepted',
          },
          include: { team: true },
        });
      }

      // 2b. Team Captaincy logic for Team B (or any team without a captain)
      if (contest.isTeamBased && participant.teamId && !participant.team?.captainId) {
        await tx.contestTeam.update({
          where: { id: participant.teamId },
          data: { captainId: userId },
        });
      }

      // 3. Update contest escrow and potentially set opponent
      const updateData: Prisma.ContestUpdateInput = {
        escrowTotal: { increment: contest.stake },
      };

      // For 1v1 contests, set opponent and activate
      if (!contest.isGroup) {
        updateData.opponent = { connect: { id: userId } };
        updateData.state = 'active';
        updateData.isOpen = false;
      }

      // 4. Create escrow transaction record
      await tx.transaction.create({
        data: {
          senderId: userId,
          receiverId: userId,
          amount: contest.stake,
          type: 'escrow_hold',
          status: 'success',
          reference: `escrow_accept_${contestId}`,
          metadata: {
            action: 'JOINED_CONTEST',
            contestId: contest.id,
            game: contest.game,
            category: contest.category?.name,
          },
        },
      });

      return tx.contest.update({
        where: { id: contestId },
        data: updateData,
        include: {
          host: true,
          opponent: true,
          category: true,
          participants: true,
        },
      });
    }, { timeout: 15000 }).then(async (contest) => {
      // 1. In-app notification for host
      await this.notificationsService.create(contest.hostId, {
        header: 'Contest Accepted',
        info: `@${contest.opponent?.username} has accepted your challenge! The contest is now active.`,
        type: 'contest_accepted',
        contestId: contest.id,
      });

      // 2. Email notification for host
      await this.mailService.queueMail({
        to: contest.host.email,
        subject: 'Your Challenge Was Accepted!',
        templateName: 'contest-status',
        context: {
          title: 'Challenge Accepted!',
          message: `@${contest.opponent?.username} has accepted your challenge. The contest is now active.`,
          statusLabel: 'Active',
          statusClass: 'accepted',
          categoryName: contest.category?.name || 'General',
          stake: contest.stake.toLocaleString(),
          opponentUsername: contest.opponent?.username,
          contestId: contest.id,
          currentYear: new Date().getFullYear(),
        },
      });

      return this.serializeContest(contest);
    });
  }

  /**
   * Decline a contest invitation.
   * For direct challenges (non-open), this refunds the host's stake.
   */
  async declineContest(contestId: string, userId: string, dto: DeclineContestDto) {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      include: { participants: true, category: true },
    });

    if (!contest) {
      throw new NotFoundException('Contest not found');
    }

    const isInvited =
      contest.opponentId === userId ||
      contest.participants.some((p) => p.userId === userId);

    if (!isInvited) {
      throw new ForbiddenException('You are not invited to this contest');
    }

    const canDecline = contest.state === 'pending' || (contest.state === 'active' && contest.isGroup);
    if (!canDecline) {
      throw new BadRequestException('Cannot decline a contest that is already active');
    }

    return this.prisma.$transaction(async (tx) => {
      // Mark this user as declined
      await tx.contestParticipant.upsert({
        where: {
          contestId_userId: { contestId, userId },
        },
        update: { status: 'declined' },
        create: {
          contestId,
          userId,
          status: 'declined',
          stakeHeld: 0,
        },
      });

      // For direct challenges (non-open), refund the host and cancel
      if (!contest.isOpen) {
        // Refund host's stake
        const hostParticipant = contest.participants.find((p) => p.userId === contest.hostId);
        if (hostParticipant && hostParticipant.stakeHeld > 0) {
          await tx.user.update({
            where: { id: contest.hostId },
            data: { balance: { increment: hostParticipant.stakeHeld } },
          });

          await tx.contestParticipant.update({
            where: { id: hostParticipant.id },
            data: { status: 'refunded', stakeHeld: 0 },
          });

          // Record refund transaction
          await tx.transaction.create({
            data: {
              senderId: contest.hostId,
              receiverId: contest.hostId,
              amount: hostParticipant.stakeHeld,
              type: 'escrow_refund',
              status: 'success',
              reference: `escrow_decline_refund_${contestId}`,
            },
          });
        }

        // Cancel the contest
        return tx.contest.update({
          where: { id: contestId },
          data: {
            state: 'cancelled',
            isOpen: false,
            escrowTotal: 0,
          },
          include: {
            host: true,
            opponent: true,
          },
        });
      }

      // For open contests, just return the updated contest
      return tx.contest.findUnique({
        where: { id: contestId },
        include: { host: true, opponent: true },
      });
    }, { timeout: 15000 }).then(async (contest) => {
      // Notify host that opponent declined
      if (contest && contest.host) {
        await this.notificationsService.create(contest.host.id, {
          header: 'Contest Declined',
          info: `@${contest.opponent?.username} has declined your challenge.`,
          type: 'contest_declined',
          contestId: contest.id,
        });

        // Email notification for host
        await this.mailService.queueMail({
          to: contest.host.email,
          subject: 'Contest Declined',
          templateName: 'contest-status',
          context: {
            title: 'Challenge Declined',
            message: `@${contest.opponent?.username} has declined your challenge.`,
            statusLabel: 'Declined',
            statusClass: 'declined',
            categoryName: 'Contest', // We don't have category joined here but it's okay
            stake: (contest.stake || 0).toLocaleString(),
            opponentUsername: contest.opponent?.username,
            contestId: contest.id,
            currentYear: new Date().getFullYear(),
          },
        });

        // If it was a direct challenge that got cancelled, notify about refund too
        if (contest.state === 'cancelled') {
           await this.notificationsService.create(contest.host.id, {
            header: 'Refund Processed',
            info: `Your stake for the contest against @${contest.opponent?.username} has been refunded.`,
            type: 'escrow_refund',
            contestId: contest.id,
          });

          await this.mailService.queueMail({
            to: contest.host.email,
            subject: 'Refund Processed - SkillGap',
            templateName: 'contest-status',
            context: {
              title: 'Stake Refunded',
              message: `Your stake for the contest against @${contest.opponent?.username} has been refunded to your wallet because the challenge was declined.`,
              statusLabel: 'Refunded',
              statusClass: 'refunded',
              categoryName: 'Contest',
              stake: (contest.stake || 0).toLocaleString(),
              contestId: contest.id,
              currentYear: new Date().getFullYear(),
            },
          });
        }
      }
      return contest;
    });
  }


  /**
   * Cancel a contest and refund all participants.
   * Only the host can cancel, and only if not settled.
   */
  async cancelContest(contestId: string, userId: string) {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      include: { participants: true, category: true },
    });

    if (!contest) {
      throw new NotFoundException('Contest not found');
    }

    if (contest.hostId !== userId) {
      throw new ForbiddenException('Only the host can cancel the contest');
    }

    if (contest.settled || contest.state === 'completed') {
      throw new BadRequestException('Cannot cancel a settled contest');
    }

    return this.prisma.$transaction(async (tx) => {
      // Refund all participants who have stakeHeld > 0
      for (const participant of contest.participants) {
        if (participant.stakeHeld > 0) {
          await tx.user.update({
            where: { id: participant.userId },
            data: { balance: { increment: participant.stakeHeld } },
          });

          await tx.contestParticipant.update({
            where: { id: participant.id },
            data: { status: 'refunded', stakeHeld: 0 },
          });

          // Create refund transaction record
          await tx.transaction.create({
            data: {
              senderId: participant.userId,
              receiverId: participant.userId,
              amount: participant.stakeHeld,
              type: 'escrow_refund',
              status: 'success',
              reference: `escrow_refund_${contestId}`,
              metadata: {
                action: 'CANCELLED_CONTEST',
                contestId: contest.id,
                game: contest.game,
                category: contest.category?.name,
              },
            },
          });
        }
      }

      // 2. Update contest state and soft-delete for host
    return tx.contest.update({
      where: { id: contestId },
      data: {
        state: 'cancelled',
        isOpen: false,
        escrowTotal: 0,
        hiddenBy: {
          push: userId,
        },
      },
      include: {
        host: true,
        category: true,
        participants: {
          include: { user: true },
        },
      },
    });
    }, { timeout: 15000 }).then(async (contest) => {
      // Notify participants about cancellation and refund
      for (const participant of contest.participants) {
        // Only notify if they actually joined/accepted or were the host
        if (participant.status === 'refunded' && participant.user) {
          // 1. In-app notification
          await this.notificationsService.create(participant.userId, {
            header: 'Contest Cancelled',
            info:
              participant.userId === contest.hostId
                ? 'Your contest has been cancelled and your stake has been refunded to your wallet.'
                : `@${contest.host.username} has cancelled the contest. Your stake has been refunded to your wallet.`,
            type: 'contest_cancelled',
            contestId: contest.id,
          });

          // 2. Email notification
          await this.mailService.queueMail({
            to: participant.user.email,
            subject: 'Contest Cancelled - SkillGap',
            templateName: 'contest-status',
            context: {
              title: 'Contest Cancelled',
              message:
                participant.userId === contest.hostId
                  ? 'Your contest has been cancelled and your stake has been refunded to your wallet.'
                  : `@${contest.host.username} has cancelled the contest. Your stake has been refunded to your wallet.`,
              statusLabel: 'Cancelled',
              statusClass: 'cancelled',
              categoryName: 'Contest',
              stake: (contest.stake || 0).toLocaleString(),
              opponentUsername: contest.host.username,
              contestId: contest.id,
              currentYear: new Date().getFullYear(),
            },
          });
        }
      }
      return contest;
    });
  }

  async getContestById(id: string, currentUserId?: string) {
    const contest = await this.prisma.contest.findUnique({
      where: { id },
      include: {
        host: {
          include: {
            blocksSent: true,
            blocksReceived: true,
          },
        },
        opponent: true,
        category: true,
        referee: true,
        participants: { include: { user: true, team: true } },
        teams: {
          include: {
            captain: true,
            participants: { include: { user: true } },
          },
        },
      },
    });

    if (!contest) {
      throw new NotFoundException('Contest not found');
    }

    // Check for mutual blocks if currentUserId is provided
    if (currentUserId && currentUserId !== contest.hostId) {
      const isBlocked = contest.host.blocksSent.some(b => b.blockedId === currentUserId) ||
                        contest.host.blocksReceived.some(b => b.blockerId === currentUserId);
      
      if (isBlocked && contest.state === 'pending') {
        throw new ForbiddenException('You cannot view this contest due to a block');
      }
    }

    return this.serializeContest(contest);
  }

  /**
   * SHARE-02 / D-08 / D-10: anonymous-safe preview for SSR/Open-Graph unfurling.
   *
   * Returns a hand-built safe subset (NEVER a spread of the Prisma row) for a
   * non-terminal contest whose host is live and whose opponent is
   * absent-or-live; otherwise returns `null` (the controller maps `null` to a
   * 404). The subset deliberately excludes participant financial fields
   * (`stakeHeld`), the referee, `hiddenBy`, votes, chat, and any host
   * credential/contact field (T-06-01).
   *
   * OQ-4 / D-04 / D-05 / D-10 (review M1): this deliberately does NOT require
   * `isOpen`. D-05 requires a host to be able to share their OWN non-open
   * contest, so an `isOpen:false` contest owned by a live host is intentionally
   * previewable. D-10's "private/unavailable" branch is limited to states the
   * anonymous preview can actually evaluate — terminal state (`settled`/
   * `cancelled`/`completed`) or a soft-deleted host/opponent. Actual view/join
   * remains governed by the app's existing authorization (`getContestById`).
   */
  async getContestPreview(id: string) {
    const contest = await this.prisma.contest.findUnique({
      where: { id },
      include: {
        host: { select: { username: true, image: true, deletedAt: true } },
        category: { select: { id: true, name: true, image: true } },
        opponent: { select: { deletedAt: true } },
        participants: { select: { status: true } },
      },
    });

    if (!contest) {
      return null;
    }

    const isTerminal =
      contest.settled ||
      contest.state === 'cancelled' ||
      contest.state === 'completed';
    const hostIsLive = !!contest.host && contest.host.deletedAt == null;
    const opponentIsAvailable =
      !contest.opponent || contest.opponent.deletedAt == null;

    if (isTerminal || !hostIsLive || !opponentIsAvailable) {
      return null;
    }

    return {
      id: contest.id,
      category: contest.category
        ? {
            id: contest.category.id,
            name: contest.category.name,
            image: contest.category.image,
          }
        : null,
      stake: contest.stake,
      state: contest.state,
      settled: contest.settled,
      isOpen: contest.isOpen,
      host: {
        username: contest.host.username,
        image: contest.host.image,
      },
      participantCount: contest.participants.filter(
        (p) => p.status === 'accepted',
      ).length,
      imageUrl: contest.imageUrl,
    };
  }

  async getUserContests(
    userId: string,
    pagination: { page: number; limit: number },
  ) {
    const query: any = {
      where: {
        AND: [
          {
            OR: [
              { hostId: userId },
              { opponentId: userId },
              { participants: { some: { userId } } },
              { refereeId: userId },
            ],
          },
          {
            NOT: {
              hiddenBy: {
                has: userId,
              },
            },
          },
        ],
      },
      include: {
        host: true,
        opponent: true,
        category: true,
        participants: true,
        teams: {
          include: {
            captain: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' as const },
    };

    const result = await paginate<{ id: string; participants?: Array<{ status: string }> | null }>(
      this.prisma,
      'contest',
      query,
      {
        page: pagination.page,
        perPage: pagination.limit,
      },
    );

    // CNT-01 / D-16: serialize accepted members only for each item, preserving
    // `meta`/`links` so historical pending rows are filtered at read time.
    // D-07 / SHARE-01: each item also receives the additive plural `shareUrl`.
    return {
      ...result,
      data: result.data.map((contest) => this.serializeContest(contest)),
    };
  }

  async getPublicContests(pagination: {
    page: number;
    limit: number;
    trending?: boolean;
    categoryId?: string;
    currentUserId?: string;
  }) {
    const { currentUserId } = pagination;
    const blockedUserIds = currentUserId 
      ? await this.blocksService.getMutualBlockIds(currentUserId) 
      : [];

    const query: Prisma.ContestFindManyArgs = {
      where: { 
        settled: false, 
        isOpen: true,
        state: { not: 'cancelled' },
        host: { deletedAt: null },
        OR: [
          { opponentId: null },
          { opponent: { deletedAt: null } }
        ],
        ...(pagination.categoryId && { categoryId: pagination.categoryId }),
        ...(blockedUserIds.length > 0 && {
          hostId: { notIn: blockedUserIds }
        }),
      },
      orderBy: pagination.trending
        ? { stake: 'desc' as const }
        : { createdAt: 'desc' as const },
      include: { 
        host: true, 
        opponent: true, 
        category: true,
        teams: {
          include: {
            captain: true,
          },
        },
      },
    };

    // D-07 / SHARE-01: the arena list is the primary share entry point (D-04a),
    // so `paginate(...)` returns directly here and must be mapped through the
    // serializer to attach `shareUrl` to each row while preserving `meta`/`links`
    // (RESEARCH Pitfall 5).
    const result = await paginate<{ id: string; participants?: Array<{ status: string }> | null }>(
      this.prisma,
      'contest',
      query,
      {
        page: pagination.page,
        perPage: pagination.limit,
      },
    );

    return {
      ...result,
      data: result.data.map((contest) => this.serializeContest(contest)),
    };
  }

  async getTopContests() {
    const allCategories = await this.prisma.category.findMany();

    const categoryMap = new Map<string, {
      id: string;
      name: string;
      image: string;
      description: string;
      contests: number;
      userIds: Set<string>;
    }>();

    for (const cat of allCategories) {
      categoryMap.set(cat.id, {
        id: cat.id,
        name: cat.name,
        image: cat.image,
        description: cat.description,
        contests: 0,
        userIds: new Set(),
      });
    }

    const activeContests = await this.prisma.contest.findMany({
      where: { 
        isGroup: false, 
        settled: false,
        state: { not: 'cancelled' },
        host: { deletedAt: null },
        OR: [
          { opponentId: null },
          { opponent: { deletedAt: null } }
        ],
      },
    });

    for (const contest of activeContests) {
      if (!contest.categoryId || !categoryMap.has(contest.categoryId)) continue;

      const entry = categoryMap.get(contest.categoryId);
      entry.contests += 1;
      entry.userIds.add(contest.hostId);
      if (contest.opponentId) {
        entry.userIds.add(contest.opponentId);
      }
    }

    const trendingCategories = Array.from(categoryMap.values()).map((cat) => ({
      id: cat.id,
      name: cat.name,
      image: cat.image,
      description: cat.description,
      contests: cat.contests,
      users: cat.userIds.size,
    }));

    if (activeContests.length === 0) {
      trendingCategories.sort(() => 0.5 - Math.random());
    } else {
      trendingCategories.sort((a, b) => b.contests + b.users - (a.contests + a.users));
    }

    return trendingCategories.slice(0, 10);
  }

  /**
   * Start a group contest, locking it from late joiners and moving it to the active state.
   */
  async startContest(contestId: string, userId: string) {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      include: { participants: { include: { user: true } }, category: true, referee: true },
    });

    if (!contest) {
      throw new NotFoundException('Contest not found');
    }

    if (contest.hostId !== userId) {
      throw new ForbiddenException('Only the host can start the contest');
    }

    if (!contest.isGroup) {
      throw new BadRequestException('Only group contests can be manually started');
    }

    if (contest.state !== 'pending') {
      throw new BadRequestException('Contest cannot be started at this stage');
    }

    // CNT-01 / D-14 / D-16: count accepted members only. Pending invitees are
    // retained as the invite record but do not satisfy the start threshold.
    if (contest.participants.filter((p) => p.status === 'accepted').length < 2) {
      throw new BadRequestException('Cannot start a contest with less than 2 participants');
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Update state
      const updatedContest = await tx.contest.update({
        where: { id: contestId },
        data: {
          state: 'active',
          isOpen: false,
        },
        include: {
          host: true,
          category: true,
        },
      });

      return updatedContest;
    }).then(async (updatedContest) => {
      // 2. Notifications
      const promises = [];

      for (const participant of contest.participants) {
        if (participant.userId === userId) continue;

        const participantUser = participant.user;
        if (!participantUser) continue;

        const message = `The contest ${updatedContest.category?.name || 'you joined'} has officially started! Good luck!`;

        promises.push(
          this.notificationsService.create(participantUser.id, {
            header: 'Contest Started',
            info: message,
            type: 'contest_accepted',
            contestId: contest.id,
          })
        );

        promises.push(
          this.mailService.queueMail({
            to: participantUser.email,
            subject: 'Contest Started - SkillGap',
            templateName: 'contest-status',
            context: {
              title: 'Contest Started',
              message,
              statusLabel: 'Active',
              statusClass: 'active',
              categoryName: updatedContest.category?.name || 'Contest',
              stake: (updatedContest.stake || 0).toLocaleString(),
              opponentUsername: updatedContest.host.username,
              contestId: updatedContest.id,
              currentYear: new Date().getFullYear(),
            },
          })
        );
      }

      const refereeId = contest.refereeId;
      if (refereeId) {
        promises.push(
          this.notificationsService.create(refereeId, {
            header: 'Contest Started',
            info: `A contest you are refereeing (${updatedContest.category?.name || 'General'}) has officially started!`,
            type: 'referee_invite',
            contestId: contest.id,
          })
        );

        if (contest.referee) {
            promises.push(
              this.mailService.queueMail({
                to: contest.referee.email,
                subject: 'Contest Started (Referee) - SkillGap',
                templateName: 'contest-status',
                context: {
                  title: 'Contest Started',
                  message: `A contest you are refereeing (${updatedContest.category?.name || 'General'}) has officially started!`,
                  statusLabel: 'Active',
                  statusClass: 'active',
                  categoryName: updatedContest.category?.name || 'Contest',
                  stake: (updatedContest.stake || 0).toLocaleString(),
                  opponentUsername: updatedContest.host.username,
                  contestId: updatedContest.id,
                  currentYear: new Date().getFullYear(),
                },
              })
            );
        }
      }

      await Promise.allSettled(promises);

      return updatedContest;
    });
  }

  /**
   * Settle a contest with escrow-based payout.
   * Winner receives total escrow minus commission.
   */
  async settleContest(contestId: string, userId: string, dto: SettleContestDto) {
    const { winnerId } = dto;

    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      include: { participants: true, category: true },
    });

    if (!contest) {
      throw new NotFoundException('Contest not found');
    }

    if (contest.settled || contest.state === 'completed') {
      throw new ConflictException('Contest already settled');
    }

    if (contest.state !== 'active' && contest.state !== 'voting') {
      throw new BadRequestException('Contest must be active or voting to settle');
    }

    // Validate winner is a participant
    const winnerParticipant = contest.participants.find((p) => p.userId === winnerId && p.status === 'accepted');
    if (!winnerParticipant) {
      throw new BadRequestException('Invalid winner ID');
    }

    return this.executePayout(contestId, winnerId);
  }

  /**
   * Can be called by settleContest, VotingService, or Referee settlement.
   */
  async executePayout(contestId: string, winnerId: string, winnerTeamId?: string, tx?: Prisma.TransactionClient) {
    // D-07: captured inside the transaction, before step 6 zeroes escrowTotal,
    // and reported by the post-commit receipt. The public return shape is
    // unchanged (callers still receive the payout contest object).
    let winnerPayoutOut = 0;
    const performPayout = async (client: Prisma.TransactionClient) => {
      const contest = await client.contest.findUnique({
        where: { id: contestId },
        include: {
          participants: { include: { user: true } },
          teams: { include: { participants: { include: { user: true } } } },
          category: true,
        },
      });

      if (!contest) throw new NotFoundException('Contest not found');

      // FIX-04: atomic once-only claim. This is the first write in the payout
      // transaction; a concurrent settlement blocks on the row lock, then
      // re-evaluates `settled = false` and matches 0 rows -> ConflictException.
      // Uses `client` so the guard protects every caller (settleContest's own
      // transaction, the VotingService vote transaction, and disputes
      // resolution); a losing vote-triggered payout rolls its whole transaction
      // back. On count === 0 we throw before any balance/ledger write.
      const claim = await client.contest.updateMany({
        where: { id: contestId, settled: false },
        data: { settled: true },
      });
      if (claim.count !== 1) {
        throw new ConflictException('Contest already settled');
      }

      const settings = await this.systemSettingsService.getSettings();
      const platformCommission = this.systemSettingsService.calculateCommission(contest.escrowTotal, settings.platformCommission, settings.platformCommissionType);
      const refereeCommission = contest.refereeId ? this.systemSettingsService.calculateCommission(contest.escrowTotal, settings.refereeCommission, settings.refereeCommissionType) : 0;
      const totalCommission = platformCommission + refereeCommission;
      const winnerPayout = contest.escrowTotal - totalCommission;
      winnerPayoutOut = winnerPayout;

      const loserId = winnerId === contest.hostId ? contest.opponentId : contest.hostId;

      // 1. Pay winner from escrow
      if (contest.isTeamBased && winnerTeamId) {
        // Team-based payout: split winnerPayout among winning team members
        const winningTeam = contest.teams.find(t => t.id === winnerTeamId);
        if (winningTeam) {
          const memberPayout = winnerPayout / winningTeam.participants.length;
          for (const participant of winningTeam.participants) {
            await client.user.update({
              where: { id: participant.userId },
              data: { balance: { increment: memberPayout } },
            });
          }
        }
      } else {
        // Individual payout
        await client.user.update({
          where: { id: winnerId },
          data: {
            balance: { increment: winnerPayout },
            wins: { increment: 1 },
          },
        });
      }

      // 1b. Pay referee if exists and accepted
      if (contest.refereeId && contest.refereeStatus === 'accepted' && refereeCommission > 0) {
        await client.user.update({
          where: { id: contest.refereeId },
          data: { balance: { increment: refereeCommission } },
        });

        await client.transaction.create({
          data: {
            senderId: contest.hostId,
            receiverId: contest.refereeId,
            amount: refereeCommission,
            type: 'settlement',
            status: 'success',
            reference: `ref_comm_${contestId}`,
          },
        });
      }

      // 2. Increment loser's losses
      if (!contest.isTeamBased && loserId) {
        await client.user.update({
          where: { id: loserId },
          data: { losses: { increment: 1 } },
        });
      } else if (contest.isTeamBased && winnerTeamId) {
        const losingTeam = contest.teams.find(t => t.id !== winnerTeamId);
        if (losingTeam) {
          // Increment losses for all losing team members if we track that
        }
      }

      // 3. Create payout transaction records for all participants
      for (const participant of contest.participants) {
        if (participant.status === 'accepted') {
          const isWinner = participant.userId === winnerId || (winnerTeamId && participant.teamId === winnerTeamId);
          
          await client.transaction.create({
            data: {
              senderId: contest.hostId,
              receiverId: participant.userId,
              amount: isWinner ? (contest.isTeamBased ? (winnerPayout / (contest.teams.find(t => t.id === winnerTeamId)?.participants.length || 1)) : winnerPayout) : 0,
              type: 'settlement',
              status: 'success',
              reference: `settle_${contestId}`,
              metadata: {
                action: isWinner ? 'WON_CONTEST' : 'LOST_CONTEST',
                contestId: contest.id,
                game: contest.game,
                category: contest.category?.name,
              },
            },
          });
        }
      }

      // 4. Create earning record (platform commission)
      const day = new Date().toLocaleDateString('en-US', { weekday: 'long' });
      await client.earning.create({
        data: {
          amount: platformCommission,
          day: day,
        },
      });

      // 5. Update all participants to completed
      await client.contestParticipant.updateMany({
        where: { contestId, status: 'accepted' },
        data: { stakeHeld: 0 },
      });

      // 6. Update contest status
      return client.contest.update({
        where: { id: contestId },
        data: {
          settled: true,
          state: 'completed',
          winnerId,
          winnerTeamId,
          escrowTotal: 0,
        },
        include: {
          host: true,
          opponent: true,
          winner: true,
          category: true,
          // M-2-01: serialize accepted members only. The settle response and
          // castVote's evaluationResult.data must never report pending invitees
          // as players. The field stays an array (no envelope/type change).
          participants: { where: { status: 'accepted' } },
        },
      });
    };

    const payoutContest = tx ? await performPayout(tx) : await this.prisma.$transaction(performPayout, { timeout: 15000 });

    const winner = payoutContest.winner;
    const loser = winner?.id === payoutContest.hostId ? payoutContest.opponent : payoutContest.host;

    // Post-commit side effects (D-08). Each effect is contained independently
    // so a single transient failure (notification, mail, or gateway) cannot
    // suppress the remaining effects — in particular the `contest.settled`
    // business event consumed by the rewards system. Best-effort only: log
    // identifiers and never rethrow, so a committed settlement is never turned
    // into an error. On the standalone settleContest path this runs after
    // commit; on tx-supplied paths (vote/dispute) performPayout(tx) is awaited
    // inside the caller's transaction, so it still runs before the enclosing
    // commit — an acknowledged residual (M-2-03), not a post-commit guarantee
    // on those paths.
    const runBestEffort = async (label: string, effect: () => unknown) => {
      try {
        await effect();
      } catch (err) {
        // Identifiers only — never payloads or secrets.
        this.logger.error(
          `Post-commit settlement side effect '${label}' failed for contest ${payoutContest.id}: ${(err as Error).message}`,
        );
      }
    };

    if (winner) {
      await runBestEffort('winner notification', () =>
        this.notificationsService.create(winner.id, {
          header: 'You Won!',
          info: `Congratulations! You won the contest against @${loser?.username || 'Opponent'} and earned ${formatCurrency(winnerPayoutOut)}.`,
          type: 'contest_won',
        }),
      );

      await runBestEffort('winner mail', () =>
        this.mailService.queueMail({
          to: winner.email,
          subject: 'Victory! You won the contest on SkillGap',
          templateName: 'contest-result',
          context: {
            firstname: winner.firstname,
            isWinner: true,
            opponentUsername: loser?.username || 'Opponent',
            payout: winnerPayoutOut.toLocaleString(),
            currentYear: new Date().getFullYear(),
          },
        }),
      );
    }

    if (loser) {
      await runBestEffort('loser notification', () =>
        this.notificationsService.create(loser.id, {
          header: 'Contest Ended',
          info: `The contest against @${winner?.username || 'Opponent'} has ended. Better luck next time!`,
          type: 'contest_lost',
        }),
      );

      await runBestEffort('loser mail', () =>
        this.mailService.queueMail({
          to: loser.email,
          subject: 'Contest Results - SkillGap',
          templateName: 'contest-result',
          context: {
            firstname: loser.firstname,
            isWinner: false,
            opponentUsername: winner?.username || 'Opponent',
            currentYear: new Date().getFullYear(),
          },
        }),
      );
    }

    // BROADCAST REAL-TIME UPDATES
    // 1. Global leaderboard update
    await runBestEffort('leaderboard broadcast', () =>
      this.eventsGateway.server.emit('leaderboard:update'),
    );

    // 2. Individual balance updates
    if (winner) {
      await runBestEffort('winner balance emit', async () => {
        const updatedWinner = await this.prisma.user.findUnique({ where: { id: winner.id }, select: { balance: true } });
        if (updatedWinner) {
          this.eventsGateway.emitToUser(winner.id, 'balance:update', { balance: updatedWinner.balance });
        }
      });
    }

    if (loser) {
      await runBestEffort('loser balance emit', async () => {
        const updatedLoser = await this.prisma.user.findUnique({ where: { id: loser.id }, select: { balance: true } });
        if (updatedLoser) {
          this.eventsGateway.emitToUser(loser.id, 'balance:update', { balance: updatedLoser.balance });
        }
      });
    }

    // 3. Emit event for rewards system. Contained like the rest, but isolated
    // so no earlier effect can prevent this business event from firing.
    await runBestEffort('contest.settled event', () => {
      this.eventEmitter.emit('contest.settled', {
        contestId: payoutContest.id,
        winnerId: winner?.id,
        loserId: loser?.id,
      });
    });

    return payoutContest;
  }

  async getContestVotes(contestId: string) {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      select: {
        id: true,
        state: true,
        votingStartedAt: true,
        votes: {
          include: {
            voter: { select: { id: true, username: true, image: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!contest) throw new NotFoundException('Contest not found');

    const deadline = contest.votingStartedAt
      ? new Date(contest.votingStartedAt.getTime() + 30 * 60 * 1000).toISOString()
      : null;

    return {
      contestId: contest.id,
      state: contest.state,
      votingStartedAt: contest.votingStartedAt?.toISOString() || null,
      votes: contest.votes,
      deadline,
    };
  }

  async acceptReferee(contestId: string, userId: string) {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      include: { 
        host: true,
        referee: { include: { roles: { include: { role: true } } } }
      },
    });

    // Check if the user accepting is a player
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { include: { role: true } } },
    });

    if (user) {
      const userRoles = user.roles.map((ur) => ur.role.name);
      if (userRoles.length !== 1 || userRoles[0] !== 'user') {
        throw new ForbiddenException('Only players can be referees');
      }
    }

    if (!contest) {
      throw new NotFoundException('Contest not found');
    }

    if (contest.state !== 'pending' && contest.state !== 'active') {
      throw new BadRequestException('Contest is no longer in a state to accept a referee');
    }

    // Check if the user is actually the invited referee
    const isInvited = contest.refereeId === userId || 
                      (contest.pendingRefereeEmail && 
                       (await this.prisma.user.findUnique({ where: { id: userId } }))?.email === contest.pendingRefereeEmail);

    if (!isInvited) {
      throw new ForbiddenException('You are not invited as a referee for this contest');
    }

    return this.prisma.$transaction(async (tx) => {
      return tx.contest.update({
        where: { id: contestId },
        data: {
          referee: { connect: { id: userId } },
          pendingRefereeEmail: null,
          refereeStatus: 'accepted',
        },
        include: { host: true, category: true },
      });
    }, { timeout: 15000 }).then(async (updatedContest) => {
      // Notify host
      await this.notificationsService.create(updatedContest.hostId, {
        header: 'Referee Accepted',
        info: `@${(await this.prisma.user.findUnique({ where: { id: userId } }))?.username} has accepted to referee your contest!`,
        type: 'referee_accepted',
      });
      return updatedContest;
    });
  }

  async declineReferee(contestId: string, userId: string) {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
    });

    if (!contest) {
      throw new NotFoundException('Contest not found');
    }

    const isInvited = contest.refereeId === userId || 
                      (contest.pendingRefereeEmail && 
                       (await this.prisma.user.findUnique({ where: { id: userId } }))?.email === contest.pendingRefereeEmail);

    if (!isInvited) {
      throw new ForbiddenException('You are not invited as a referee for this contest');
    }

    return this.prisma.$transaction(async (tx) => {
      return tx.contest.update({
        where: { id: contestId },
        data: {
          referee: { disconnect: true },
          pendingRefereeEmail: null,
          refereeStatus: 'declined',
        },
        include: { host: true },
      });
    }, { timeout: 15000 }).then(async (updatedContest) => {
      // Notify host
      await this.notificationsService.create(updatedContest.hostId, {
        header: 'Referee Declined',
        info: `The invited referee has declined your request.`,
        type: 'referee_declined',
      });
      return updatedContest;
    });
  }

  async disputeContest(contestId: string, userId: string, payload: { description: string, evidence: Express.Multer.File[] }) {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      include: { participants: true, teams: true },
    });

    if (!contest) throw new NotFoundException('Contest not found');

    // Participant check
    const isParticipant = contest.participants.some(p => p.userId === userId && p.status === 'accepted');
    if (!isParticipant) throw new ForbiddenException('Only participants can dispute the contest');

    // Captain check for teams
    if (contest.isTeamBased) {
      const isCaptain = contest.teams.some(t => t.captainId === userId);
      if (!isCaptain) throw new ForbiddenException('Only team captains can dispute the contest');
    }

    // Upload evidence
    const evidenceUrls: string[] = [];
    if (payload.evidence && payload.evidence.length > 0) {
      for (const file of payload.evidence) {
        const upload = await this.mediaService.uploadImage(file.path || file.buffer, 'image');
        if (file.path) {
          try { await fs.unlink(file.path); } catch (e) {} // cleanup temp file
        }
        evidenceUrls.push(upload.secure_url);
      }
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Find or create Dispute
      let dispute = await tx.dispute.findFirst({
        where: { contestId },
      });

      if (!dispute) {
        dispute = await tx.dispute.create({
          data: {
            contestId,
            hostId: contest.hostId,
            opponentId: contest.opponentId || userId,
            game: contest.game || 'Contest',
            stake: contest.stake,
            isGroup: contest.isGroup,
            description: payload.description, // Deprecated but keep for now
            imageUrl: evidenceUrls[0] || null, // Deprecated but keep for now
          },
        });
      }

      // 2. Create Dispute Message
      const newMessage = await tx.disputeMessage.create({
        data: {
          disputeId: dispute.id,
          userId,
          message: payload.description || '',
          evidence: evidenceUrls,
        },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              image: true,
              firstname: true,
              lastname: true,
              roles: {
                select: {
                  role: {
                    select: { name: true }
                  }
                }
              },
            }
          }
        },
      });

      const chatMessage = {
        ...newMessage,
        user: newMessage.user ? {
          ...newMessage.user,
          roles: newMessage.user.roles.map((ur: any) => ur.role.name)
        } : null
      };

      // Broadcast the message to the dispute room
      this.eventsGateway.emitToDispute(dispute.id, "dispute:message", chatMessage);

      // 3. Mark contest as disputed
      await tx.contest.update({
        where: { id: contestId },
        data: { state: 'disputed' },
      });

      return dispute;
    }, { timeout: 15000 });
  }

  async getDisputeHistory(contestId: string) {
    const dispute = await this.prisma.dispute.findFirst({
      where: { contestId },
      include: {
        messages: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                image: true,
                firstname: true,
                lastname: true,
                roles: {
                  select: {
                    role: {
                      select: { name: true }
                    }
                  }
                },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!dispute) throw new NotFoundException('Dispute not found');

    return {
      ...dispute,
      messages: dispute.messages.map(msg => ({
        ...msg,
        user: msg.user ? {
          ...msg.user,
          roles: msg.user.roles.map((ur: any) => ur.role.name)
        } : null
      }))
    };
  }
}
