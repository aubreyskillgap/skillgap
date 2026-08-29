import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { CreateChatMessageDto } from '../dto';
import { PrismaService } from 'src/prisma/prisma.service';
import { MediaService } from 'src/modules/media/media.service';
import { EventsGateway } from '../../events/events.gateway';

@Injectable()
export class ContestChatService {
  constructor(
    private prisma: PrismaService,
    private mediaService: MediaService,
    private eventsGateway: EventsGateway,
  ) {}

  async getChatHistory(contestId: string, userId: string, pagination: { page: number; limit: number }) {
    await this.validateParticipation(contestId, userId);

    // Lazy check: if no messages exist, create a system message
    if (pagination.page === 1) {
      const count = await this.prisma.contestChatMessage.count({
        where: { contestId },
      });

      if (count === 0) {
        await this.sendSystemMessage(contestId, 'Discussion start. Use this space to coordinate and share your thought.');
      }
    }

    const messages = await this.prisma.contestChatMessage.findMany({
      where: { contestId },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            image: true,
            roles: {
              select: {
                role: {
                  select: { name: true }
                }
              }
            }
          },
        },
        replyTo: {
          include: {
            user: {
              select: {
                username: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: (pagination.page - 1) * pagination.limit,
      take: pagination.limit,
    });
    
    return messages.map(msg => ({
      ...msg,
      user: msg.user ? {
        ...msg.user,
        roles: msg.user.roles.map((ur: any) => ur.role.name)
      } : null
    }));
  }

  async sendSystemMessage(contestId: string, message: string) {
    const newMessage = await this.prisma.contestChatMessage.create({
      data: {
        contestId,
        userId: null,
        message,
      },
    });

    this.eventsGateway.emitToContest(contestId, 'chat:system', { message: newMessage.message });
    return newMessage;
  }

  async sendMessage(
    contestId: string,
    userId: string,
    dto: CreateChatMessageDto,
    files?: Express.Multer.File[],
  ) {
    await this.validateParticipation(contestId, userId);

    let attachmentUrls: string[] = [];
    if (files && files.length > 0) {
      const uploadPromises = files.map(file => this.mediaService.uploadImage(file.buffer));
      const uploadResults = await Promise.all(uploadPromises);
      attachmentUrls = uploadResults.map(result => result.secure_url);
    }

    if (!dto.message && attachmentUrls.length === 0) {
      throw new BadRequestException('Message or attachment is required');
    }

    const newMessage = await this.prisma.contestChatMessage.create({
      data: {
        contestId,
        userId,
        message: dto.message,
        attachments: attachmentUrls,
        replyToId: dto.replyToId,
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            image: true,
            roles: {
              select: {
                role: {
                  select: { name: true }
                }
              }
            }
          },
        },
        replyTo: {
          include: {
            user: {
              select: {
                username: true,
              },
            },
          },
        },
      },
    });

    const chatMessage = {
      ...newMessage,
      user: newMessage.user ? {
        ...newMessage.user,
        roles: newMessage.user.roles.map((ur: any) => ur.role.name)
      } : null
    };

    // Emit to socket room (excluding sender if broadcastToContest handles it, or just use emitToContest)
    this.eventsGateway.broadcastToContest(userId, contestId, 'chat:message', chatMessage);

    return chatMessage;
  }

  private async validateParticipation(contestId: string, userId: string) {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      include: {
        participants: {
          where: { userId, status: 'accepted' },
        },
      },
    });

    if (!contest) {
      throw new NotFoundException('Contest not found');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { 
        roles: {
          select: {
            role: {
              select: {
                name: true
              }
            }
          }
        }
      },
    });

    const isHost = contest.hostId === userId;
    const isParticipant = contest.participants.length > 0;
    const isAdmin = user?.roles?.some(ur => ur.role.name === 'admin' || ur.role.name === 'super admin');

    if (!isHost && !isParticipant && !isAdmin) {
      throw new ForbiddenException('You are not a participant of this contest');
    }
  }
}
