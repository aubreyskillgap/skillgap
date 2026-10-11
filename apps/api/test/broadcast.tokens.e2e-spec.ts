import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { describeDb } from './helpers/describe-db';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * NOTF-02 token lifecycle e2e (05-03 Task 3): platform-aware registration keeps
 * the legacy column (C1), malformed tokens are rejected, tokens reassign by
 * unique value, logout removal works, and the backfill is idempotent.
 */
describeDb('Broadcast token lifecycle (e2e) — NOTF-02', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp({
      expoPushService: {
        sendBatch: jest.fn().mockResolvedValue([]),
        chunkPushNotifications: (messages: unknown[]) => [messages],
        chunkPushNotificationReceiptIds: (ids: unknown[]) => [ids],
        getReceipts: jest.fn().mockResolvedValue({}),
        isExpoPushToken: (token: string) =>
          token.startsWith('ExpoPushToken[') ||
          token.startsWith('ExponentPushToken['),
      },
    });
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  const patchToken = (token: string, body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .patch('/api/v1/users/push-token')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const deleteToken = (token: string, body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .delete('/api/v1/users/push-token')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  it('registers a platform-aware token and keeps the legacy column (C1)', async () => {
    const user = await seedUser(prisma);
    const token = mintToken({ sub: user.id, email: user.email });

    const res = await patchToken(token, {
      token: 'ExponentPushToken[valid]',
      platform: 'ios',
    });

    expect(res.status).toBe(200);

    const row = await prisma.pushToken.findUnique({
      where: { token: 'ExponentPushToken[valid]' },
    });
    expect(row).not.toBeNull();
    expect(row?.platform).toBe('ios');
    expect(row?.userId).toBe(user.id);

    const fresh = await prisma.user.findUnique({ where: { id: user.id } });
    expect(fresh?.expoPushToken).toBe('ExponentPushToken[valid]');
  });

  it('rejects a malformed token with 400 and stores nothing (WARNING 4)', async () => {
    const user = await seedUser(prisma);
    const token = mintToken({ sub: user.id, email: user.email });

    const res = await patchToken(token, { token: 'not-a-token' });

    expect(res.status).toBe(400);
    expect(await prisma.pushToken.count()).toBe(0);
    const fresh = await prisma.user.findUnique({ where: { id: user.id } });
    expect(fresh?.expoPushToken).toBeNull();
  });

  it('reassigns a re-registered token to the current user', async () => {
    const userA = await seedUser(prisma);
    const userB = await seedUser(prisma);
    const tokenA = mintToken({ sub: userA.id, email: userA.email });
    const tokenB = mintToken({ sub: userB.id, email: userB.email });

    await patchToken(tokenA, { token: 'ExponentPushToken[shared]' });
    await patchToken(tokenB, { token: 'ExponentPushToken[shared]' });

    const rows = await prisma.pushToken.findMany({
      where: { token: 'ExponentPushToken[shared]' },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(userB.id);
  });

  it('removes the token row and clears the legacy column on logout', async () => {
    const user = await seedUser(prisma);
    const token = mintToken({ sub: user.id, email: user.email });

    await patchToken(token, { token: 'ExponentPushToken[bye]' });

    const res = await deleteToken(token, { token: 'ExponentPushToken[bye]' });
    expect(res.status).toBe(200);

    expect(await prisma.pushToken.count()).toBe(0);
    const fresh = await prisma.user.findUnique({ where: { id: user.id } });
    expect(fresh?.expoPushToken).toBeNull();
  });

  it('backfills legacy tokens idempotently', async () => {
    const user = await seedUser(prisma);
    await prisma.user.update({
      where: { id: user.id },
      data: { expoPushToken: 'ExponentPushToken[backfill]' },
    });

    const backfill = () =>
      prisma.$executeRawUnsafe(`
        INSERT INTO "push_tokens" ("id","userId","token","platform","lastSeenAt","createdAt","updatedAt")
        SELECT gen_random_uuid()::text, u."id", u."expoPushToken", 'unknown', now(), now(), now()
        FROM "users" u
        WHERE u."expoPushToken" IS NOT NULL AND u."expoPushToken" <> ''
        ON CONFLICT ("token") DO NOTHING;
      `);

    await backfill();
    const first = await prisma.pushToken.count();
    const distinct = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>(
      'SELECT count(DISTINCT "token")::bigint AS count FROM "push_tokens"',
    );
    expect(first).toBe(Number(distinct[0].count));

    await backfill();
    const second = await prisma.pushToken.count();
    expect(second).toBe(first);
  });
});
