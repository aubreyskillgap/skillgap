import { forwardRef, Inject, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@skillgap/prisma';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateDisputeDto } from './dto';
import { EventsGateway } from '../events/events.gateway';
import { MediaService } from '../media/media.service';
import { ContestsService } from '../contests/contests.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MailService } from '../mail/mail.service';
import { PaginationDto } from '../../common/dto/pagination.dto';
import * as fs from 'fs/promises';

@Injectable()
export class DisputesService {
  constructor(
    private prisma: PrismaService,
    private eventsGateway: EventsGateway,
    private mediaService: MediaService,
    @Inject(forwardRef(() => ContestsService))
    private contestsService: ContestsService,
    private notificationsService: NotificationsService,
    private mailService: MailService,
  ) {}

  async create(dto: CreateDisputeDto, tx?: Prisma.TransactionClient) {
    const client = tx || this.prisma;
    return client.dispute.create({
      data: {
        ...dto,
      },
    });
  }

  async findAll(pagination: PaginationDto) {
    const { page = 1, perPage = 10, search, status } = pagination;
    const skip = (page - 1) * perPage;

    const where: Prisma.DisputeWhereInput = {};

    if (status === 'ongoing') {
      where.settled = false;
    } else if (status === 'resolved') {
      where.settled = true;
    }

    if (search) {
      where.OR = [
        { id: { contains: search, mode: 'insensitive' } },
        { 
          host: {
            OR: [
              { username: { contains: search, mode: 'insensitive' } },
              { firstname: { contains: search, mode: 'insensitive' } },
              { lastname: { contains: search, mode: 'insensitive' } },
            ]
          }
        },
        { 
          opponent: {
            OR: [
              { username: { contains: search, mode: 'insensitive' } },
              { firstname: { contains: search, mode: 'insensitive' } },
              { lastname: { contains: search, mode: 'insensitive' } },
            ]
          }
        }
      ];
    }

    const [disputes, total] = await Promise.all([
      this.prisma.dispute.findMany({
        where,
        skip,
        take: perPage,
        include: {
          contest: {
            include: {
              category: true,
              referee: true,
              winner: true,
              winnerTeam: true,
              participants: {
                include: {
                  user: {
                    select: {
                      id: true,
                      username: true,
                      image: true,
                      firstname: true,
                      lastname: true,
                    }
                  }
                }
              },
              teams: {
                include: {
                  captain: {
                    select: {
                      id: true,
                      username: true,
                      image: true,
                      firstname: true,
                      lastname: true,
                    }
                  },
                  participants: {
                    include: {
                      user: {
                        select: {
                          id: true,
                          username: true,
                          image: true,
                          firstname: true,
                          lastname: true,
                        }
                      }
                    }
                  }
                }
              }
            }
          }, 
          host: true, 
          opponent: true 
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.dispute.count({ where }),
    ]);

    const transformedDisputes = disputes.map(d => ({
      ...d,
      category: d.contest?.category?.name || 'Unknown',
      participants: `${d.host?.firstname} ${d.host?.lastname}, ${d.opponent?.firstname} ${d.opponent?.lastname}`,
      referee: d.contest?.referee ? `${d.contest.referee.firstname} ${d.contest.referee.lastname}` : 'None',
      status: d.settled ? 'Resolved' : 'Ongoing',
    }));

    return {
      data: transformedDisputes,
      meta: {
        currentPage: page,
        totalPages: Math.ceil(total / perPage),
        totalItems: total,
        hasNextPage: page * perPage < total,
        hasPrevPage: page > 1,
      },
    };
  }

  async getStats() {
    const now = new Date();
    const startOfWeek = new Date(now);
    const day = startOfWeek.getDay() || 7;
    startOfWeek.setHours(0, 0, 0, 0);
    if (day !== 1) {
      startOfWeek.setDate(startOfWeek.getDate() - (day - 1));
    }

    const [totalOngoing, ongoingThisWeek, totalResolved, resolvedThisWeek] = await Promise.all([
      this.prisma.dispute.count({ where: { settled: false } }),
      this.prisma.dispute.count({ where: { settled: false, createdAt: { gte: startOfWeek } } }),
      this.prisma.dispute.count({ where: { settled: true } }),
      this.prisma.dispute.count({ where: { settled: true, createdAt: { gte: startOfWeek } } }),
    ]);

    return {
      totalOngoing,
      ongoingThisWeek,
      totalResolved,
      resolvedThisWeek,
    };
  }

  async findOne(id: string) {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id },
      include: { 
        contest: {
          include: {
            category: true,
            referee: true,
            winner: true,
            winnerTeam: true,
            participants: {
              include: {
                user: {
                  select: {
                    id: true,
                    username: true,
                    image: true,
                    firstname: true,
                    lastname: true,
                  }
                }
              }
            },
            teams: {
              include: {
                captain: {
                  select: {
                    id: true,
                    username: true,
                    image: true,
                    firstname: true,
                    lastname: true,
                  }
                },
                participants: {
                  include: {
                    user: {
                      select: {
                        id: true,
                        username: true,
                        image: true,
                        firstname: true,
                        lastname: true,
                      }
                    }
                  }
                }
              }
            }
          }
        }, 
        host: true, 
        opponent: true,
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
            } 
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!dispute) {
      throw new NotFoundException('Dispute not found');
    }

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

  async findByContestId(contestId: string) {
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

    if (!dispute) return null;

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

  async createMessage(disputeId: string, userId: string | null, message: string, files: Express.Multer.File[], tx?: Prisma.TransactionClient) {
    const client = tx || this.prisma;
    
    // Validate dispute existence
    const disputeExists = await client.dispute.findUnique({
      where: { id: disputeId }
    });
    if (!disputeExists) {
      throw new NotFoundException('Dispute not found');
    }

    let evidence: string[] = [];
    if (files && files.length > 0) {
      const uploadPromises = files.map(async file => {
        const result = await this.mediaService.uploadImage(file.path || file.buffer);
        if (file.path) {
          try { await fs.unlink(file.path); } catch (e) {} // cleanup temp file
        }
        return result;
      });
      const uploadResults = await Promise.all(uploadPromises);
      evidence = uploadResults.map(res => res.secure_url);
    }

    const newMessage = await client.disputeMessage.create({
      data: {
        disputeId,
        userId,
        message: message || '',
        evidence,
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

    this.eventsGateway.emitToDispute(disputeId, 'dispute:message', {
      ...newMessage,
      user: newMessage.user ? {
        ...newMessage.user,
        roles: newMessage.user.roles.map((ur: any) => ur.role.name)
      } : null
    });

    return {
      ...newMessage,
      user: newMessage.user ? {
        ...newMessage.user,
        roles: newMessage.user.roles.map((ur: any) => ur.role.name)
      } : null
    };
  }

  async settle(id: string) {
    return this.prisma.dispute.update({
      where: { id },
      data: { settled: true },
    });
  }

  async resolveDispute(id: string, winnerId: string, winnerTeamId?: string) {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id },
      include: { contest: true }
    });

    if (!dispute) {
      throw new NotFoundException('Dispute not found');
    }

    if (dispute.settled) {
      throw new BadRequestException('Dispute is already settled');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Execute payout via ContestsService
      // We pass the transaction client to ensure atomicity
      await this.contestsService.executePayout(
        dispute.contestId, 
        winnerId, 
        winnerTeamId,
        tx as any
      );

      // 2. Mark dispute as settled (Minimal update inside TX)
      return tx.dispute.update({
        where: { id },
        data: { settled: true }
      });
    }, { timeout: 30000 });

    // --- Post-transaction Enhancements ---

    // 1. Enrich data for notifications and return (Outside TX)
    const enrichedDispute = await this.prisma.dispute.findUnique({
      where: { id: result.id },
      include: {
        contest: {
          include: {
            category: true,
            winner: true,
            winnerTeam: true,
            participants: {
              include: { user: true }
            },
            teams: {
              include: {
                captain: true,
                participants: {
                  include: { user: true }
                }
              }
            }
          }
        },
        host: true,
        opponent: true
      }
    });

    // 2. Real-time broadcast for UI reactivity
    this.eventsGateway.emitToDispute(id, 'dispute:resolved', {
      winnerId,
      winnerTeamId,
      settled: true
    });

    // 3. Notifications & Emails
    try {
      const winnerUser = await this.prisma.user.findUnique({ where: { id: winnerId } });
      if (winnerUser && enrichedDispute) {
        // Find all recipients (main winner or entire team)
        const recipients = [];
        if (winnerTeamId && enrichedDispute.contest?.teams) {
          const team = enrichedDispute.contest.teams.find(t => t.id === winnerTeamId);
          if (team?.participants) {
            recipients.push(...team.participants.map(p => p.user));
          }
        } else {
          recipients.push(winnerUser);
        }

        for (const recipient of recipients) {
          // In-app notification
          await this.notificationsService.create(recipient.id, {
            header: 'Dispute Resolved',
            info: `Admin has resolved the dispute for "${enrichedDispute.contest?.category?.name || 'Contest'}" in your favor!`,
            type: 'dispute_resolved',
            contestId: enrichedDispute.contestId,
          });

          // Email notification
          await this.mailService.queueMail({
            to: (recipient as any).email,
            subject: 'Dispute Resolved - You Won!',
            templateName: 'contest-result',
            context: {
              firstname: (recipient as any).firstname,
              isWinner: true,
              opponentUsername: winnerId === enrichedDispute.hostId 
                ? enrichedDispute.opponent?.username 
                : enrichedDispute.host?.username,
              payout: enrichedDispute.stake, 
            }
          });
        }
      }
    } catch (error) {
      console.error('Error sending resolution notifications:', error);
      // Don't throw here as the transaction is already committed
    }

    return enrichedDispute || result;
  }
}
