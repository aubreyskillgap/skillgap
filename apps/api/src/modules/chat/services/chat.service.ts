import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@skillgap/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { EventsGateway } from 'src/modules/events/events.gateway';
import { NotificationsService } from 'src/modules/notifications/notifications.service';
import { BlocksService } from 'src/modules/blocks/blocks.service';
import { SendMessageDto } from '../dto';

const SENDER_SELECT = { id: true, username: true, image: true } as const;

/**
 * Private 1:1 chat (CHAT-03/04/05, D-01..D-26).
 *
 * Every method is caller-scoped: identity comes from the controller
 * (`req.user.sub`), never the request body, and every conversation read/write
 * goes through `requireParticipant` (IDOR guard, T-04-12). Broadcast/notify run
 * AFTER the write transaction commits (no side effects inside `$transaction`).
 */
@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsGateway: EventsGateway,
    private readonly notifications: NotificationsService,
    private readonly blocksService: BlocksService,
  ) {}

  /** Normalized ordered pair: `[a,b].sort().join(':')` (D-02). */
  private pairKey(a: string, b: string): string {
    return [a, b].sort().join(':');
  }

  private async assertNotBlocked(me: string, otherId: string): Promise<void> {
    const blocked = await this.blocksService.getMutualBlockIds(me);
    if (blocked.includes(otherId)) {
      throw new ForbiddenException("You can't message this player.");
    }
  }

  /**
   * Find-or-create the 1:1 thread for the ordered pair. Race-safe via the
   * `pairKey` unique constraint (`upsert`, with a P2002 catch-and-re-read for
   * the concurrent-create window) — two concurrent first messages converge on
   * one thread (D-02, RESEARCH Pattern 1/Pitfall 5).
   */
  async findOrCreateConversation(me: string, otherId: string) {
    if (otherId === me) {
      throw new BadRequestException(
        'You cannot start a conversation with yourself',
      );
    }
    await this.assertNotBlocked(me, otherId);

    const pairKey = this.pairKey(me, otherId);
    try {
      const conversation = await this.prisma.conversation.upsert({
        where: { pairKey },
        create: {
          pairKey,
          participants: { create: [{ userId: me }, { userId: otherId }] },
        },
        update: {},
        include: {
          participants: {
            include: {
              user: {
                select: {
                  id: true,
                  username: true,
                  image: true,
                  isOnline: true,
                },
              },
            },
          },
          messages: { take: 1, orderBy: { createdAt: 'desc' } },
        },
      });
      return this.toConversationSummary(conversation, me);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.conversation.findUniqueOrThrow({
          where: { pairKey },
          include: {
            participants: {
              include: {
                user: {
                  select: {
                    id: true,
                    username: true,
                    image: true,
                    isOnline: true,
                  },
                },
              },
            },
            messages: { take: 1, orderBy: { createdAt: 'desc' } },
          },
        });
        return this.toConversationSummary(existing, me);
      }
      throw error;
    }
  }

  /** IDOR guard: 404 for an unknown conversation, 403 for a non-member (T-04-12). */
  private async requireParticipant(
    conversationId: string,
    userId: string,
  ): Promise<void> {
    const membership = await this.prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      select: { id: true },
    });
    if (membership) return;

    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { id: true },
    });
    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }
    throw new ForbiddenException(
      'You are not a participant of this conversation',
    );
  }

  /**
   * Server-authoritative send: persist in a transaction (bump lastMessageAt,
   * clear both participants' hiddenAt, increment the RECIPIENT's unreadCount),
   * then broadcast to the conversation room + recipient, then notify per the
   * presence-branched delivery policy (D-10/D-12). Idempotent on
   * `(senderId, clientId)` for offline outbox flush (A5/T-04-16).
   */
  async sendMessage(
    conversationId: string,
    senderId: string,
    dto: SendMessageDto,
  ) {
    await this.requireParticipant(conversationId, senderId);

    const participants = await this.prisma.conversationParticipant.findMany({
      where: { conversationId },
      select: { userId: true },
    });
    const other = participants.find((p) => p.userId !== senderId);
    if (!other) {
      throw new NotFoundException('Conversation not found');
    }

    await this.assertNotBlocked(senderId, other.userId);

    let message: Prisma.PrivateMessageGetPayload<{
      include: { sender: { select: typeof SENDER_SELECT } };
    }>;
    try {
      message = await this.prisma.$transaction(async (tx) => {
        const created = await tx.privateMessage.create({
          data: {
            conversationId,
            senderId,
            body: dto.body,
            clientId: dto.clientId ?? null,
          },
          include: { sender: { select: SENDER_SELECT } },
        });
        await tx.conversation.update({
          where: { id: conversationId },
          data: { lastMessageAt: created.createdAt },
        });
        // A new message un-hides the thread for both participants (D-05).
        await tx.conversationParticipant.updateMany({
          where: { conversationId },
          data: { hiddenAt: null },
        });
        // Recipient-only unread; the sender's unread is never touched (D-18).
        await tx.conversationParticipant.updateMany({
          where: { conversationId, userId: other.userId },
          data: { unreadCount: { increment: 1 } },
        });
        return created;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        dto.clientId
      ) {
        const existing = await this.prisma.privateMessage.findFirst({
          where: { senderId, clientId: dto.clientId },
          include: { sender: { select: SENDER_SELECT } },
        });
        if (existing) return existing;
      }
      throw error;
    }

    // AFTER commit: broadcast + notify (never side effects inside the tx).
    this.eventsGateway.emitToConversation(
      conversationId,
      'chat:message',
      message,
    );
    this.eventsGateway.emitToUser(other.userId, 'chat:message', message);

    const recipient = await this.prisma.user.findUnique({
      where: { id: other.userId },
      select: { isOnline: true },
    });

    const notificationDto = {
      header: message.sender.username,
      info: message.body.slice(0, 140),
      type: 'chat',
    };

    if (recipient?.isOnline) {
      // Online: in-app row + socket, NO OS push.
      await this.notifications.create(other.userId, notificationDto, {
        push: 'none',
      });
    } else {
      // Offline: in-app row WITH preview + generic OS hint + deep link (D-12).
      await this.notifications.create(other.userId, notificationDto, {
        push: 'hint',
        data: { url: '/(tabs)/mainApp/chat/' + senderId },
      });
    }

    return message;
  }

  /**
   * Map a conversation row (with `participants[].user` + `messages[0]`) to the
   * client summary. Only the caller's unread is ever exposed (D-18).
   */
  private toConversationSummary(
    conversation: {
      id: string;
      lastMessageAt: Date;
      participants: Array<{
        userId: string;
        unreadCount?: number;
        user?: {
          id: string;
          username: string | null;
          image: string | null;
          isOnline: boolean;
        } | null;
      }>;
      messages?: Array<{ body: string; createdAt: Date }>;
    },
    callerId: string,
    callerUnread?: number,
  ) {
    const counterparty =
      conversation.participants.find((p) => p.userId !== callerId)?.user ??
      null;
    const lastMessage = conversation.messages?.[0] ?? null;
    const callerParticipant = conversation.participants.find(
      (p) => p.userId === callerId,
    );
    return {
      id: conversation.id,
      counterparty,
      lastMessageSnippet: lastMessage?.body ?? null,
      lastMessageAt: lastMessage?.createdAt ?? conversation.lastMessageAt,
      unreadCount: callerUnread ?? callerParticipant?.unreadCount ?? 0,
    };
  }
}
