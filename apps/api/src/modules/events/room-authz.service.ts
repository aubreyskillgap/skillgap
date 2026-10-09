import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

/**
 * SEC-02 room-authorization predicates (D-08/D-09).
 *
 * Prisma-only on purpose: keeping this service free of any `ChatModule` import
 * avoids a `ChatModule <-> EventsModule` cycle. `PrismaModule` is `@Global`, so
 * the injected client is available without importing it.
 *
 * Every method is a read-only membership check. Unauthorized joins are refused
 * by the gateway via an ack; this service never mutates state and never throws
 * for an unknown room id (it returns `false`, which the gateway turns into a
 * refusal ack so the socket stays connected).
 */
@Injectable()
export class RoomAuthzService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The EXACT admin predicate from `contest-chat.service.ts:182`: only the
   * `admin` / `super admin` roles count — the base `user` role never does.
   */
  private async isAdmin(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        roles: { select: { role: { select: { name: true } } } },
      },
    });
    return (
      user?.roles?.some(
        (ur) => ur.role.name === 'admin' || ur.role.name === 'super admin',
      ) ?? false
    );
  }

  /**
   * D-08: admins are NEVER conversation participants; only a real
   * `ConversationParticipant` row grants access to `conversation:<id>`.
   */
  async isConversationParticipant(
    conversationId: string,
    userId: string,
  ): Promise<boolean> {
    const row = await this.prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      select: { id: true },
    });
    return !!row;
  }

  /**
   * Mirrors `ContestChatService.validateParticipation` (host OR accepted
   * participant OR admin/super admin) plus the referee, plus a team-contest
   * captain even while their participant row is still `pending`
   * (`voting.service.ts:305-309` treats ALL captains as eligible `vote:cast`
   * voters, so refusing a pending captain would sever live voting updates).
   */
  async canJoinContestRoom(
    contestId: string,
    userId: string,
  ): Promise<boolean> {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      select: {
        hostId: true,
        refereeId: true,
        participants: {
          where: { userId, status: 'accepted' },
          select: { id: true },
        },
        teams: {
          where: { captainId: userId },
          select: { id: true },
        },
      },
    });

    if (!contest) return false;
    if (contest.hostId === userId) return true;
    if (contest.refereeId === userId) return true;
    if (contest.participants.length > 0) return true;
    if (contest.teams.length > 0) return true;
    return this.isAdmin(userId);
  }

  /**
   * Dispute host/opponent or the underlying contest's referee; admins may join
   * too. Unknown dispute id -> `false` (refused).
   */
  async canJoinDisputeRoom(
    disputeId: string,
    userId: string,
  ): Promise<boolean> {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id: disputeId },
      select: {
        hostId: true,
        opponentId: true,
        contest: { select: { refereeId: true } },
      },
    });

    if (!dispute) return false;
    if (dispute.hostId === userId) return true;
    if (dispute.opponentId === userId) return true;
    if (dispute.contest?.refereeId === userId) return true;
    return this.isAdmin(userId);
  }
}
