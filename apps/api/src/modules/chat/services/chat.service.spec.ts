import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ChatService } from './chat.service';

/**
 * Unit coverage for the find-or-create / block / unread semantics (04-04
 * Task 2). DB and socket collaborators are mocked; the e2e suite
 * (`chat.messaging.e2e-spec.ts`) proves the same behavior against real Prisma.
 */
describe('ChatService (unit)', () => {
  let prisma: any;
  let eventsGateway: any;
  let notifications: any;
  let blocksService: any;
  let mediaService: any;
  let service: ChatService;

  const date = new Date('2026-01-01T00:00:00.000Z');

  const conversationRow = {
    id: 'conv-1',
    pairKey: 'a:b',
    lastMessageAt: date,
    participants: [
      {
        userId: 'a',
        unreadCount: 0,
        user: { id: 'a', username: 'alice', image: null, isOnline: true },
      },
      {
        userId: 'b',
        unreadCount: 0,
        user: { id: 'b', username: 'bob', image: null, isOnline: true },
      },
    ],
    messages: [],
  };

  beforeEach(() => {
    prisma = {
      conversation: {
        upsert: jest.fn(),
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
      },
      conversationParticipant: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      privateMessage: {
        create: jest.fn(),
        findFirst: jest.fn(),
      },
      user: { findUnique: jest.fn().mockResolvedValue({ id: 'b' }) },
      $transaction: jest.fn(),
    };
    eventsGateway = { emitToConversation: jest.fn(), emitToUser: jest.fn() };
    notifications = { create: jest.fn().mockResolvedValue({}) };
    blocksService = { getMutualBlockIds: jest.fn().mockResolvedValue([]) };
    mediaService = {
      uploadImage: jest
        .fn()
        .mockResolvedValue({ secure_url: 'https://cdn.test/chat.jpg' }),
    };
    service = new ChatService(
      prisma,
      eventsGateway,
      notifications,
      blocksService,
      mediaService,
    );
  });

  it('find-or-create is idempotent and normalizes the pairKey regardless of argument order', async () => {
    prisma.conversation.upsert.mockResolvedValue(conversationRow);

    const first = await service.findOrCreateConversation('a', 'b');
    const second = await service.findOrCreateConversation('b', 'a');

    expect(prisma.conversation.upsert).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ where: { pairKey: 'a:b' } }),
    );
    expect(prisma.conversation.upsert).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ where: { pairKey: 'a:b' } }),
    );
    expect(first.id).toBe('conv-1');
    expect(second.id).toBe('conv-1');
  });

  it('rejects an unknown peer with 404 instead of a raw FK error', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null);

    await expect(
      service.findOrCreateConversation('a', 'missing'),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.conversation.upsert).not.toHaveBeenCalled();
  });

  it('sendMessage rejects a mutually-blocked pair and does not persist', async () => {
    prisma.conversationParticipant.findUnique.mockResolvedValue({ id: 'p-a' });
    prisma.conversationParticipant.findMany.mockResolvedValue([
      { userId: 'a' },
      { userId: 'b' },
    ]);
    blocksService.getMutualBlockIds.mockResolvedValue(['b']);

    await expect(
      service.sendMessage('conv-1', 'a', { body: 'hi' } as any),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.privateMessage.create).not.toHaveBeenCalled();
  });

  it('increments only the recipient unreadCount and broadcasts after commit', async () => {
    prisma.conversationParticipant.findUnique.mockResolvedValue({ id: 'p-a' });
    prisma.conversationParticipant.findMany.mockResolvedValue([
      { userId: 'a' },
      { userId: 'b' },
    ]);

    const created = {
      id: 'm1',
      conversationId: 'conv-1',
      senderId: 'a',
      body: 'hi',
      clientId: null,
      createdAt: date,
      sender: { id: 'a', username: 'alice', image: null },
    };
    const tx = {
      privateMessage: { create: jest.fn().mockResolvedValue(created) },
      conversation: { update: jest.fn().mockResolvedValue({}) },
      conversationParticipant: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    prisma.$transaction.mockImplementation(async (cb: any) => cb(tx));
    prisma.user.findUnique.mockResolvedValue({ isOnline: true });

    const result = await service.sendMessage('conv-1', 'a', {
      body: 'hi',
    } as any);
    expect(result).toBe(created);

    const recipientCall = tx.conversationParticipant.updateMany.mock.calls.find(
      (c: any[]) => c[0].where.userId === 'b',
    );
    expect(recipientCall[0].data.unreadCount).toEqual({ increment: 1 });

    const senderIncrement =
      tx.conversationParticipant.updateMany.mock.calls.find(
        (c: any[]) => c[0].where.userId === 'a' && c[0].data.unreadCount,
      );
    expect(senderIncrement).toBeUndefined();

    expect(eventsGateway.emitToConversation).toHaveBeenCalledWith(
      'conv-1',
      'chat:message',
      created,
    );
    expect(notifications.create).toHaveBeenCalledWith(
      'b',
      // The in-app row must carry the sender so the mobile Notifications tap can
      // deep-link to the conversation instead of falling through to a dead route.
      expect.objectContaining({ type: 'chat', senderId: 'a' }),
      { push: 'none' },
    );
  });

  it('rejects a message with neither body nor attachments', async () => {
    prisma.conversationParticipant.findUnique.mockResolvedValue({ id: 'p-a' });
    prisma.conversationParticipant.findMany.mockResolvedValue([
      { userId: 'a' },
      { userId: 'b' },
    ]);

    await expect(
      service.sendMessage('conv-1', 'a', { body: '   ' } as any, []),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('uploads attachments and persists their secure URLs for an attachment-only message', async () => {
    prisma.conversationParticipant.findUnique.mockResolvedValue({ id: 'p-a' });
    prisma.conversationParticipant.findMany.mockResolvedValue([
      { userId: 'a' },
      { userId: 'b' },
    ]);
    mediaService.uploadImage
      .mockResolvedValueOnce({ secure_url: 'https://cdn.test/one.jpg' })
      .mockResolvedValueOnce({ secure_url: 'https://cdn.test/two.jpg' });

    const created = {
      id: 'm2',
      conversationId: 'conv-1',
      senderId: 'a',
      body: '',
      attachments: ['https://cdn.test/one.jpg', 'https://cdn.test/two.jpg'],
      clientId: null,
      createdAt: date,
      sender: { id: 'a', username: 'alice', image: null },
    };
    const tx = {
      privateMessage: { create: jest.fn().mockResolvedValue(created) },
      conversation: { update: jest.fn().mockResolvedValue({}) },
      conversationParticipant: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    prisma.$transaction.mockImplementation(async (cb: any) => cb(tx));
    prisma.user.findUnique.mockResolvedValue({ isOnline: true });

    const files = [
      { buffer: Buffer.from('a') },
      { buffer: Buffer.from('b') },
    ] as any;

    const result = await service.sendMessage(
      'conv-1',
      'a',
      { body: '' } as any,
      files,
    );

    expect(result).toBe(created);
    expect(mediaService.uploadImage).toHaveBeenCalledTimes(2);
    expect(tx.privateMessage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          body: '',
          attachments: [
            'https://cdn.test/one.jpg',
            'https://cdn.test/two.jpg',
          ],
        }),
      }),
    );
    expect(notifications.create).toHaveBeenCalledWith(
      'b',
      expect.objectContaining({ info: 'Sent an attachment' }),
      expect.any(Object),
    );
  });
});
