import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateNotificationDto } from './dto';
import { PrismaService } from '../../prisma/prisma.service';
import { EventsGateway } from '../events/events.gateway';
import { paginate, PaginatedResult } from '../../common/utils/paginator';
import { Expo, ExpoPushMessage } from 'expo-server-sdk';

@Injectable()
export class NotificationsService {
  private expo: Expo;

  constructor(
    private prisma: PrismaService,
    private eventsGateway: EventsGateway,
  ) {
    this.expo = new Expo();
  }

  async create(userId: string, dto: CreateNotificationDto) {
    const notification = await this.prisma.notification.create({
      data: {
        userId,
        ...dto,
      },
      include: {
        contest: {
          include: {
            host: true,
            opponent: true,
            category: true,
            participants: true,
          },
        },
        transaction: true,
      },
    });

    // Emit via WebSocket to active app instances
    this.eventsGateway.emitToUser(userId, 'notification:new', notification);

    // Blast push notification via Expo
    const userToNotify = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { expoPushToken: true },
    });

    if (userToNotify?.expoPushToken && Expo.isExpoPushToken(userToNotify.expoPushToken)) {
      const messages: ExpoPushMessage[] = [{
        to: userToNotify.expoPushToken,
        sound: 'default',
        title: dto.header,
        body: dto.info,
        data: { notificationId: notification.id, ...dto },
      }];

      try {
        const chunks = this.expo.chunkPushNotifications(messages);
        for (const chunk of chunks) {
          await this.expo.sendPushNotificationsAsync(chunk);
        }
      } catch (error) {
        console.error('Error sending Expo push notification:', error);
      }
    }

    return notification;
  }

  async findAll(userId: string, options: { page: number; limit: number }): Promise<PaginatedResult<any>> {
    const { page, limit } = options;

    return paginate(
      this.prisma,
      'notification',
      {
        where: { userId },
        include: {
          contest: {
            include: {
              host: true,
              opponent: true,
              category: true,
              participants: true,
            },
          },
          transaction: true,
        },
        orderBy: { createdAt: 'desc' },
      },
      { page, perPage: limit },
    );
  }

  async findAllGlobal() {
    return this.prisma.notification.findMany({
      include: {
        contest: {
          include: {
            host: true,
            opponent: true,
            category: true,
            participants: true,
          },
        },
        transaction: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async markAsRead(id: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id },
    });

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    return this.prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });
  }

  async remove(id: string) {
    return this.prisma.notification.delete({
      where: { id },
    });
  }
}
