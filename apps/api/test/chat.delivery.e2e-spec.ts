import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Expo } from 'expo-server-sdk';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { EventsGateway } from '../src/modules/events/events.gateway';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { describeDb } from './helpers/describe-db';

jest.setTimeout(60_000);

/**
 * Chat delivery policy (e2e) — CHAT-05 / D-12/D-14.
 *
 * Resulting behavior: an OFFLINE recipient gets an in-app row WITH the preview
 * plus a generic OS push hint (never the message body); an ONLINE recipient gets
 * the in-app row and NO OS push; blocked pairs are never notified. The legacy
 * `create(userId, dto)` call site is unchanged (default `'full'` policy).
 */
describeDb('Chat delivery policy (e2e) — CHAT-05', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let real: NotificationsService;
  let createSpy: jest.Mock;
  let expoSpy: {
    chunkPushNotifications: jest.Mock;
    sendPushNotificationsAsync: jest.Mock;
  };
  let isExpoPushTokenSpy: jest.SpyInstance;

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  const seedRecipient = async (opts: {
    isOnline: boolean;
    pushToken?: string | null;
  }) => {
    const user = await seedUser(prisma);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        isOnline: opts.isOnline,
        expoPushToken: opts.pushToken ?? null,
      },
    });
    return user;
  };

  const startConversation = async (token: string, userId: string) => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/chat/conversations')
      .set(auth(token))
      .send({ userId });
    return res.body.data.id as string;
  };

  const sendMessage = (token: string, conversationId: string, body: string) =>
    request(app.getHttpServer())
      .post(`/api/v1/chat/conversations/${conversationId}/messages`)
      .set(auth(token))
      .send({ body });

  /** Title/body of every OS push captured so far. */
  const sentPushMessages = () =>
    expoSpy.sendPushNotificationsAsync.mock.calls.flatMap(
      (call) => call[0] as Array<{ title: string; body: string; data: any }>,
    );

  beforeAll(async () => {
    // Delegate the injected NotificationsService.create to a REAL instance so a
    // Notification row is genuinely created AND the call args stay observable.
    let instance: NotificationsService | undefined;
    createSpy = jest.fn((...args: unknown[]) =>
      instance!.create(...(args as [string, never, never])),
    );
    app = await createTestApp({
      notificationsService: { create: createSpy },
    });
    prisma = app.get(PrismaService);
    real = new NotificationsService(prisma, {
      emitToUser: jest.fn(),
    } as unknown as EventsGateway);
    instance = real;

    expoSpy = {
      chunkPushNotifications: jest.fn((messages: unknown[]) => [messages]),
      sendPushNotificationsAsync: jest.fn().mockResolvedValue([]),
    };
    (real as unknown as { expo: typeof expoSpy }).expo = expoSpy;
    // The guard uses the STATIC `Expo.isExpoPushToken`; force it true so the
    // send path executes (the test stub defaults it to false).
    isExpoPushTokenSpy = jest
      .spyOn(Expo, 'isExpoPushToken')
      .mockReturnValue(true);
  });

  afterAll(async () => {
    isExpoPushTokenSpy.mockRestore();
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
    createSpy.mockClear();
    expoSpy.chunkPushNotifications.mockClear();
    expoSpy.sendPushNotificationsAsync.mockClear();
    isExpoPushTokenSpy.mockReturnValue(true);
  });

  it('offline recipient gets a hint push (no body) + a preview row + deep link', async () => {
    const sender = await seedUser(prisma);
    const recipient = await seedRecipient({
      isOnline: false,
      pushToken: 'ExponentPushToken[recipient-1]',
    });
    const token = mintToken({ sub: sender.id, email: sender.email });
    const conversationId = await startConversation(token, recipient.id);

    const res = await sendMessage(token, conversationId, 'secret plan');
    expect(res.status).toBe(201);

    expect(createSpy).toHaveBeenCalledWith(
      recipient.id,
      expect.objectContaining({ type: 'chat', info: 'secret plan' }),
      {
        push: 'hint',
        data: { url: `/(tabs)/mainApp/chat/${sender.id}` },
      },
    );

    const pushes = sentPushMessages();
    expect(pushes).toHaveLength(1);
    expect(pushes[0].title).toBe('New message');
    expect(pushes[0].body).toBe('You have a new message.');
    // The OS push must NOT leak message content.
    expect(JSON.stringify(pushes[0])).not.toContain('secret plan');

    // The in-app row carries the preview.
    const row = await prisma.notification.findFirst({
      where: { userId: recipient.id },
    });
    expect(row?.info).toBe('secret plan');
    expect(row?.header).toBe(sender.username);
  });

  it('online recipient gets a preview row and NO OS push', async () => {
    const sender = await seedUser(prisma);
    const recipient = await seedRecipient({
      isOnline: true,
      pushToken: 'ExponentPushToken[recipient-2]',
    });
    const token = mintToken({ sub: sender.id, email: sender.email });
    const conversationId = await startConversation(token, recipient.id);

    await sendMessage(token, conversationId, 'online ping');

    expect(createSpy).toHaveBeenCalledWith(
      recipient.id,
      expect.objectContaining({ type: 'chat', info: 'online ping' }),
      { push: 'none' },
    );
    expect(expoSpy.sendPushNotificationsAsync).not.toHaveBeenCalled();

    const row = await prisma.notification.findFirst({
      where: { userId: recipient.id },
    });
    expect(row?.info).toBe('online ping');
  });

  it('a mutually-blocked pair is refused and never notified', async () => {
    const sender = await seedUser(prisma);
    const recipient = await seedRecipient({ isOnline: false });
    const token = mintToken({ sub: sender.id, email: sender.email });
    const conversationId = await startConversation(token, recipient.id);

    await prisma.userBlock.create({
      data: { blockerId: sender.id, blockedId: recipient.id },
    });

    const res = await sendMessage(token, conversationId, 'blocked');
    expect(res.status).toBe(403);
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('an offline recipient with no push token still gets a row but no OS push', async () => {
    const sender = await seedUser(prisma);
    const recipient = await seedRecipient({ isOnline: false, pushToken: null });
    const token = mintToken({ sub: sender.id, email: sender.email });
    const conversationId = await startConversation(token, recipient.id);

    await sendMessage(token, conversationId, 'no-token delivery');

    expect(createSpy).toHaveBeenCalledWith(
      recipient.id,
      expect.objectContaining({ type: 'chat' }),
      expect.objectContaining({ push: 'hint' }),
    );
    expect(expoSpy.sendPushNotificationsAsync).not.toHaveBeenCalled();
    const row = await prisma.notification.findFirst({
      where: { userId: recipient.id },
    });
    expect(row?.info).toBe('no-token delivery');
  });

  it('legacy caller create(userId, dto) with no opts still pushes header/info (default full)', async () => {
    const user = await seedRecipient({
      isOnline: true,
      pushToken: 'ExponentPushToken[legacy-1]',
    });

    await real.create(user.id, {
      header: 'Withdrawal complete',
      info: 'Your withdrawal has been processed.',
      type: 'transactionwithdrawal',
    });

    const pushes = sentPushMessages();
    expect(pushes).toHaveLength(1);
    expect(pushes[0].title).toBe('Withdrawal complete');
    expect(pushes[0].body).toBe('Your withdrawal has been processed.');

    // `{ push: 'none' }` still creates a row but sends no OS push.
    expoSpy.sendPushNotificationsAsync.mockClear();
    await real.create(
      user.id,
      { header: 'Quiet', info: 'No push', type: 'chat' },
      { push: 'none' },
    );
    expect(expoSpy.sendPushNotificationsAsync).not.toHaveBeenCalled();
    const rows = await prisma.notification.count({ where: { userId: user.id } });
    expect(rows).toBe(2);
  });
});
