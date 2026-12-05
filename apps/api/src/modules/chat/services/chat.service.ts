import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@skillgap/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { EventsGateway } from 'src/modules/events/events.gateway';
import { NotificationsService } from 'src/modules/notifications/notifications.service';
import { BlocksService } from 'src/modules/blocks/blocks.service';
import { MediaService } from 'src/modules/media/media.service';
import { HistoryQueryDto, SendMessageDto } from '../dto';
import {
  buildKeysetWhere,
  decodeCursor,
  encodeCursor,
} from '../types/message-cursor';
import {
  buildConversationKeysetWhere,
  decodeConversationCursor,
  encodeConversationCursor,
} from '../types/conversation-cursor';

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
    private readonly mediaService: MediaService,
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
   * Upload chat media through the shared MediaService (Cloudinary
   * `resource_type: 'auto'`, so images, video and files are all accepted).
   * Runs before the DB transaction; a failed upload aborts the send rather than
   * persisting a message with a dangling attachment.
   */
  private async uploadAttachments(
    files?: Express.Multer.File[],
  ): Promise<string[]> {
    if (!files || files.length === 0) return [];
    const results = await Promise.all(
      files.map((file) => this.mediaService.uploadImage(file.buffer)),
    );
    return results.map((result) => result.secure_url);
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

    const peer = await this.prisma.user.findUnique({
      where: { id: otherId },
      select: { id: true },
    });
    if (!peer) {
      throw new NotFoundException('User not found');
    }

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
    files?: Express.Multer.File[],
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

    // Upload BEFORE the transaction: Cloudinary is an external side effect and
    // must never run inside `$transaction` (money/chats share this rule).
    const attachments = await this.uploadAttachments(files);
    const body = dto.body ?? '';
    if (!body.trim() && attachments.length === 0) {
      throw new BadRequestException('Message or attachment is required');
    }

    let message: Prisma.PrivateMessageGetPayload<{
      include: { sender: { select: typeof SENDER_SELECT } };
    }>;
    try {
      message = await this.prisma.$transaction(async (tx) => {
        const created = await tx.privateMessage.create({
          data: {
            conversationId,
            senderId,
            body,
            attachments,
            clientId: dto.clientId || null,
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
          where: { senderId, clientId: dto.clientId, conversationId },
          include: { sender: { select: SENDER_SELECT } },
        });
        if (existing) return existing;
        throw new ConflictException(
          'clientId already used for another conversation',
        );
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

    const preview = message.body.trim()
      ? message.body.slice(0, 140)
      : 'Sent an attachment';
    const notificationDto = {
      header: message.sender.username,
      info: preview,
      type: 'chat',
      // Deep-link target for the in-app Notifications row: the tap opens
      // `/(tabs)/mainApp/chat/<senderId>` exactly like the push `data.url`.
      senderId,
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
   * READ-ONLY peer lookup (D-02 / review HIGH): the caller's existing 1:1 thread
   * with `otherId`, or `null` when none exists. NEVER creates a thread — the
   * mobile route keyed only by `userId` resolves `conversationId` here on mount
   * and only calls `findOrCreateConversation` on the first send. A thread with
   * zero messages is still returned so a sender can recover a
   * create-then-failed-send conversation (the list endpoint hides it).
   */
  async findConversationByPeer(me: string, otherId: string) {
    if (otherId === me) {
      throw new BadRequestException(
        'You cannot start a conversation with yourself',
      );
    }

    // A mutually-blocked counterparty's thread is hidden (D-04); a stale push
    // deep-link must not surface it. Defense-in-depth, no create.
    const blocked = await this.blocksService.getMutualBlockIds(me);
    if (blocked.includes(otherId)) return null;

    const conversation = await this.prisma.conversation.findUnique({
      where: { pairKey: this.pairKey(me, otherId) },
      include: {
        participants: {
          where: { userId: { not: me } },
          include: {
            user: {
              select: { id: true, username: true, image: true, isOnline: true },
            },
          },
        },
        messages: { take: 1, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!conversation) return null;
    return this.toConversationSummary(conversation, me);
  }

  /**
   * Newest-first message history via the manual `(createdAt, id)` keyset
   * (D-06). Never Prisma `.cursor()`; malformed cursor -> 400.
   */
  async getHistory(
    conversationId: string,
    userId: string,
    query: HistoryQueryDto,
  ) {
    await this.requireParticipant(conversationId, userId);

    const limit = Math.min(query.limit ?? 20, 50);
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;

    const rows = await this.prisma.privateMessage.findMany({
      where: {
        conversationId,
        ...(cursor ? buildKeysetWhere(cursor) : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: { sender: { select: SENDER_SELECT } },
    });

    const hasNextPage = rows.length > limit;
    const page = hasNextPage ? rows.slice(0, limit) : rows;
    const last = page.length > 0 ? page[page.length - 1] : null;
    const nextCursor =
      hasNextPage && last
        ? encodeCursor({
            createdAt: last.createdAt.toISOString(),
            id: last.id,
          })
        : null;

    return { data: page, meta: { nextCursor, hasNextPage } };
  }

  /**
   * The caller's threads, most-recent-first. Excludes blocked counterparties,
   * hidden threads (`hiddenAt`), and message-less (ghost) threads
   * (`messages: { some: {} }`) — all in the SAME Prisma `where` so the
   * `take: limit + 1` window pages without gaps (D-04/D-05; review MEDIUM).
   * Exposes only the caller's unread (D-18).
   */
  async listConversations(userId: string, query: HistoryQueryDto) {
    const limit = Math.min(query.limit ?? 20, 50);
    const blockedIds = await this.blocksService.getMutualBlockIds(userId);
    const cursor = query.cursor ? decodeConversationCursor(query.cursor) : null;
    const excluded = [userId, ...blockedIds];

    const rows = await this.prisma.conversation.findMany({
      where: {
        messages: { some: {} },
        participants: { some: { userId, hiddenAt: null } },
        AND: {
          participants: { some: { userId: { notIn: excluded } } },
        },
        ...(cursor ? buildConversationKeysetWhere(cursor) : {}),
      },
      orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: {
        participants: {
          where: { userId: { notIn: excluded } },
          include: {
            user: {
              select: { id: true, username: true, image: true, isOnline: true },
            },
          },
        },
        messages: { take: 1, orderBy: { createdAt: 'desc' } },
      },
    });

    const hasNextPage = rows.length > limit;
    const page = hasNextPage ? rows.slice(0, limit) : rows;
    const last = page.length > 0 ? page[page.length - 1] : null;
    const nextCursor =
      hasNextPage && last
        ? encodeConversationCursor({
            lastMessageAt: last.lastMessageAt.toISOString(),
            id: last.id,
          })
        : null;

    const pageIds = page.map((c) => c.id);
    const unreadRows = pageIds.length
      ? await this.prisma.conversationParticipant.findMany({
          where: { userId, conversationId: { in: pageIds } },
          select: { conversationId: true, unreadCount: true },
        })
      : [];
    const unreadByConversation = new Map(
      unreadRows.map((r) => [r.conversationId, r.unreadCount]),
    );

    return {
      data: page.map((c) =>
        this.toConversationSummary(c, userId, unreadByConversation.get(c.id)),
      ),
      meta: { nextCursor, hasNextPage },
    };
  }

  /** Reset the caller's unread and record the read pointer (D-05/D-18). */
  async markRead(
    conversationId: string,
    userId: string,
    lastReadMessageId?: string,
  ) {
    await this.requireParticipant(conversationId, userId);

    await this.prisma.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: {
        unreadCount: 0,
        lastReadAt: new Date(),
        lastReadMessageId: lastReadMessageId ?? null,
      },
    });

    return { id: conversationId, read: true };
  }

  /** Delete-for-me: hide only the caller's thread (D-05; un-hidden on send). */
  async hideConversation(conversationId: string, userId: string) {
    await this.requireParticipant(conversationId, userId);

    await this.prisma.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { hiddenAt: new Date() },
    });

    return { id: conversationId, hidden: true };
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
      messages?: Array<{
        body: string;
        attachments?: string[];
        createdAt: Date;
      }>;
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
    // Attachment-only messages have an empty body: show a neutral snippet
    // instead of a blank conversation row.
    const snippet = lastMessage
      ? lastMessage.body.trim() ||
        (lastMessage.attachments?.length ? 'Attachment' : '')
      : null;
    return {
      id: conversation.id,
      counterparty,
      lastMessageSnippet: snippet || null,
      lastMessageAt: lastMessage?.createdAt ?? conversation.lastMessageAt,
      unreadCount: callerUnread ?? callerParticipant?.unreadCount ?? 0,
    };
  }
}
