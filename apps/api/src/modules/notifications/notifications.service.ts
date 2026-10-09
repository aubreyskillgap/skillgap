import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateNotificationDto } from './dto';
import { PrismaService } from '../../prisma/prisma.service';
import { EventsGateway } from '../events/events.gateway';
import { paginate, PaginatedResult } from '../../common/utils/paginator';
import { Expo, ExpoPushMessage } from 'expo-server-sdk';
import { serializeTransaction } from '../transactions/transactions.service';

/**
 * WR-03: coerce an embedded transaction's `fee`/`netAmount` to numbers.
 *
 * `Prisma.Decimal#toJSON()` yields a STRING, so any path that returns or emits a
 * raw transaction delivers `"fee": "200"` / `"netAmount": "9800"`. The withdrawal
 * flow creates notifications through all three of these methods, making them the
 * PRIMARY delivery channel for the new fee fields, and a stringified number
 * silently misbehaves on the client (`9800 + "0"` concatenates to `"98000"`).
 *
 * The transactions mapper is reused rather than reimplemented so the coercion
 * cannot drift from the one applied to the transaction read endpoints. A
 * notification without a transaction (the common case) passes through untouched.
 */
function serializeNotification<N extends { transaction?: unknown }>(notification: N): N {
  const transaction = (notification as { transaction?: unknown }).transaction;
  if (!transaction || typeof transaction !== 'object') return notification;
  return { ...notification, transaction: serializeTransaction(transaction as object) };
}

/**
 * CHAT-05 / D-12/D-14: push policy for `create()`.
 * - `full` (default): the existing behavior — title `dto.header`, body `dto.info`.
 * - `hint`: a generic title/body with NO message content (offline chat wake-up).
 * - `none`: create the in-app row and emit the socket event, but send no OS push.
 */
export type PushPolicy = 'full' | 'hint' | 'none';

@Injectable()
export class NotificationsService {
  private expo: Expo;

  constructor(
    private prisma: PrismaService,
    private eventsGateway: EventsGateway,
  ) {
    this.expo = new Expo();
  }

  async create(
    userId: string,
    dto: CreateNotificationDto,
    opts?: { push?: PushPolicy; data?: Record<string, unknown> },
  ) {
    const created = await this.prisma.notification.create({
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

    // WR-03: map BEFORE the emit and before the return, so the socket payload
    // and the REST payload agree and both are numeric.
    const notification = serializeNotification(created);

    // Emit via WebSocket to active app instances
    this.eventsGateway.emitToUser(userId, 'notification:new', notification);

    // Blast push notification via Expo
    const userToNotify = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { expoPushToken: true },
    });

    // D-12/D-14: additive push policy. Omitting `opts` preserves the original
    // `'full'` behavior byte-for-byte (title `dto.header`, body `dto.info`).
    const push = opts?.push ?? 'full';

    if (
      push !== 'none' &&
      userToNotify?.expoPushToken &&
      Expo.isExpoPushToken(userToNotify.expoPushToken)
    ) {
      const messages: ExpoPushMessage[] = [{
        to: userToNotify.expoPushToken,
        sound: 'default',
        title: push === 'hint' ? 'New message' : dto.header,
        body: push === 'hint' ? 'You have a new message.' : dto.info,
        data: {
          notificationId: notification.id,
          ...(opts?.data ?? {}),
          ...(push === 'hint' ? {} : dto),
        },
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

    const result = await paginate(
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

    // WR-03
    return { ...result, data: result.data.map((n) => serializeNotification(n)) };
  }

  async findAllGlobal() {
    const rows = await this.prisma.notification.findMany({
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

    // WR-03
    return rows.map((n) => serializeNotification(n));
  }

  // WR-07: owner-scoped. A foreign or unknown id is a 404 (no enumeration).
  async markAsRead(id: string, userId: string) {
    const notification = await this.prisma.notification.findFirst({
      where: { id, userId },
    });

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    return this.prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });
  }

  // WR-07: owner-scoped delete. `delete` cannot carry a composite `where`, so
  // `deleteMany` is used and a zero count is a 404.
  async remove(id: string, userId: string) {
    const { count } = await this.prisma.notification.deleteMany({
      where: { id, userId },
    });

    if (count !== 1) {
      throw new NotFoundException('Notification not found');
    }

    return { id, deleted: true };
  }
}
