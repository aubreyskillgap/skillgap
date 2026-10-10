import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { describeDb } from './helpers/describe-db';
import { PrismaService } from '../src/prisma/prisma.service';
import { ExpoPushService } from '../src/modules/broadcast/services/expo-push.service';

/**
 * NOTF-01 tracer e2e: the thinnest end-to-end immediate-send path
 * (admin form -> POST /broadcast -> Broadcast persisted -> dispatch job ->
 * recipient fan-out -> send-batch -> ExpoPushService tickets).
 *
 * The queue workers run in-process against the live Redis used by the API, so
 * the fan-out is awaited by polling the recipient rows rather than by draining
 * a queue handle.
 */
describeDb('Broadcast send (e2e) — NOTF-01', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let expoPushService: { sendBatch: jest.Mock };

  beforeAll(async () => {
    app = await createTestApp({
      expoPushService: {
        sendBatch: jest.fn().mockResolvedValue([]),
        chunkPushNotifications: (messages: unknown[]) => [messages],
        chunkPushNotificationReceiptIds: (ids: unknown[]) => [ids],
        getReceipts: jest.fn().mockResolvedValue({}),
        isExpoPushToken: () => true,
      },
    });
    prisma = app.get(PrismaService);
    expoPushService = app.get(ExpoPushService) as unknown as { sendBatch: jest.Mock };
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
    expoPushService.sendBatch.mockClear();
  });

  const postBroadcast = (token: string, body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .post('/api/v1/broadcast')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const waitFor = async <T>(fn: () => Promise<T | null>, timeoutMs = 10000): Promise<T> => {
    const start = Date.now();
    for (;;) {
      const result = await fn();
      if (result) return result;
      if (Date.now() - start > timeoutMs) throw new Error('waitFor timed out');
      await new Promise((r) => setTimeout(r, 150));
    }
  };

  it('returns 201 immediately, persists a sending Broadcast, and fans out recipients', async () => {
    const admin = await seedUser(prisma);
    const token = mintToken({
      sub: admin.id,
      email: admin.email,
      permissions: ['manage notifications'],
    });

    const r1 = await seedUser(prisma);
    const r2 = await seedUser(prisma);
    const r3 = await seedUser(prisma);
    await prisma.pushToken.create({
      data: { userId: r1.id, token: 'ExponentPushToken[r1]' },
    });
    await prisma.pushToken.create({
      data: { userId: r2.id, token: 'ExponentPushToken[r2]' },
    });
    // review HIGH regression guard: production-normal NULL status is eligible.
    await prisma.pushToken.create({
      data: { userId: r3.id, token: 'ExponentPushToken[r3]' },
    });
    await prisma.user.update({ where: { id: r3.id }, data: { status: null } });

    const res = await postBroadcast(token, {
      title: 'Hello',
      body: 'World',
      segment: 'all',
    });

    expect(res.status).toBe(201);
    const broadcastId = res.body.data.id as string;
    expect(broadcastId).toBeDefined();

    const row = await prisma.broadcast.findUnique({ where: { id: broadcastId } });
    expect(row?.status).toBe('sending');

    const recipients = await waitFor(async () => {
      const count = await prisma.broadcastRecipient.count({ where: { broadcastId } });
      if (count < 3) return null;
      return prisma.broadcastRecipient.findMany({ where: { broadcastId } });
    });

    expect(recipients).toHaveLength(3);
    expect(recipients.some((r) => r.userId === r3.id)).toBe(true);

    await waitFor(async () =>
      expoPushService.sendBatch.mock.calls.length > 0 ? true : null,
    );
    const firstChunk = expoPushService.sendBatch.mock.calls[0][0] as unknown[];
    expect(firstChunk.length).toBeLessThanOrEqual(100);
  });

  it('returns 400 and enqueues nothing when zero recipients resolve', async () => {
    const admin = await seedUser(prisma);
    const token = mintToken({
      sub: admin.id,
      email: admin.email,
      permissions: ['manage notifications'],
    });

    const res = await postBroadcast(token, {
      title: 'Hello',
      body: 'World',
      segment: 'all',
    });

    expect(res.status).toBe(400);
    expect(await prisma.broadcast.count()).toBe(0);
  });

  it('rejects an over-long title with 400 (defense-in-depth, A1)', async () => {
    const admin = await seedUser(prisma);
    const token = mintToken({
      sub: admin.id,
      email: admin.email,
      permissions: ['manage notifications'],
    });
    const recipient = await seedUser(prisma);
    await prisma.pushToken.create({
      data: { userId: recipient.id, token: 'ExponentPushToken[long]' },
    });

    const res = await postBroadcast(token, {
      title: 'x'.repeat(101),
      body: 'World',
      segment: 'all',
    });

    expect(res.status).toBe(400);
  });
});
