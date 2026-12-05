import { INestApplication } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { describeDb } from './helpers/describe-db';
import { PrismaService } from '../src/prisma/prisma.service';
import { DispatchBroadcastProcessor } from '../src/modules/broadcast/processors/dispatch-broadcast.processor';

/**
 * NOTF-01 scheduling e2e (05-04 Task 3): delayed job keyed by broadcast id,
 * reschedule re-keying, cancel, 404, and the `scheduled -> sending|failed`
 * state machine performed by the dispatch processor.
 */
describeDb('Broadcast scheduling (e2e) — NOTF-01', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let pushQueue: Queue;
  let pushBatchQueue: Queue;
  let pushReceiptQueue: Queue;
  let dispatch: DispatchBroadcastProcessor;

  const future = (minutes: number) =>
    new Date(Date.now() + minutes * 60 * 1000).toISOString();

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    pushQueue = app.get<Queue>(getQueueToken('push'));
    pushBatchQueue = app.get<Queue>(getQueueToken('push-batch'));
    pushReceiptQueue = app.get<Queue>(getQueueToken('push-receipts'));
    dispatch = app.get(DispatchBroadcastProcessor);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    jest.restoreAllMocks();
    await cleanDatabase(prisma);
  });

  const seedAdmin = async () => {
    const admin = await seedUser(prisma);
    const token = mintToken({
      sub: admin.id,
      email: admin.email,
      permissions: ['manage notifications'],
    });
    return { admin, token };
  };

  const seedRecipient = async () => {
    const user = await seedUser(prisma);
    await prisma.pushToken.create({
      data: { userId: user.id, token: `ExponentPushToken[${user.id}]` },
    });
    return user;
  };

  const postBroadcast = (token: string, body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .post('/api/v1/broadcast')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  it('schedules a delayed job keyed by the broadcast id and reschedules it', async () => {
    const { token } = await seedAdmin();
    await seedRecipient();

    const res = await postBroadcast(token, {
      title: 'Hello',
      body: 'World',
      segment: 'all',
      scheduledAt: future(60),
    });
    expect(res.status).toBe(201);

    const broadcastId = res.body.data.id as string;
    const row = await prisma.broadcast.findUnique({ where: { id: broadcastId } });
    expect(row?.status).toBe('scheduled');
    expect(row?.scheduledAt).not.toBeNull();

    const job = await pushQueue.getJob(broadcastId);
    expect(job).toBeTruthy();
    const firstDelay = job?.opts.delay;

    const reschedule = await request(app.getHttpServer())
      .patch(`/api/v1/broadcast/${broadcastId}/reschedule`)
      .set('Authorization', `Bearer ${token}`)
      .send({ scheduledAt: future(120) });
    expect(reschedule.status).toBe(200);

    const newJob = await pushQueue.getJob(broadcastId);
    expect(newJob).toBeTruthy();
    expect(newJob?.opts.delay).not.toBe(firstDelay);
  });

  it('cancels a scheduled broadcast and removes its delayed job', async () => {
    const { token } = await seedAdmin();
    await seedRecipient();

    const res = await postBroadcast(token, {
      title: 'Hello',
      body: 'World',
      segment: 'all',
      scheduledAt: future(60),
    });
    const broadcastId = res.body.data.id as string;

    const cancel = await request(app.getHttpServer())
      .post(`/api/v1/broadcast/${broadcastId}/cancel`)
      .set('Authorization', `Bearer ${token}`);
    expect(cancel.status).toBe(201);

    const row = await prisma.broadcast.findUnique({ where: { id: broadcastId } });
    expect(row?.status).toBe('cancelled');
    expect(await pushQueue.getJob(broadcastId)).toBeFalsy();
  });

  it('rejects a past scheduledAt with 400', async () => {
    const { token } = await seedAdmin();
    await seedRecipient();

    const res = await postBroadcast(token, {
      title: 'Hello',
      body: 'World',
      segment: 'all',
      scheduledAt: new Date(Date.now() - 60_000).toISOString(),
    });
    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown broadcast id', async () => {
    const { token } = await seedAdmin();
    const res = await request(app.getHttpServer())
      .get('/api/v1/broadcast/00000000-0000-4000-8000-000000000000')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(404);
  });

  it('transitions scheduled -> sending at fire time', async () => {
    const { admin } = await seedAdmin();
    await seedRecipient();
    const broadcast = await prisma.broadcast.create({
      data: {
        title: 'Hello',
        body: 'World',
        segment: 'all',
        status: 'scheduled',
        scheduledAt: new Date(Date.now() + 60_000),
        createdById: admin.id,
      },
    });
    jest.spyOn(pushBatchQueue, 'addBulk').mockResolvedValue([] as any);
    jest.spyOn(pushReceiptQueue, 'add').mockResolvedValue({} as any);

    await dispatch.process({ data: { broadcastId: broadcast.id } } as any);

    const row = await prisma.broadcast.findUnique({ where: { id: broadcast.id } });
    expect(row?.status).toBe('sending');
  });

  it('fails a scheduled fire that resolves zero recipients', async () => {
    const { admin } = await seedAdmin();
    const broadcast = await prisma.broadcast.create({
      data: {
        title: 'Hello',
        body: 'World',
        segment: 'all',
        status: 'scheduled',
        scheduledAt: new Date(Date.now() + 60_000),
        createdById: admin.id,
      },
    });
    jest.spyOn(pushBatchQueue, 'addBulk').mockResolvedValue([] as any);
    jest.spyOn(pushReceiptQueue, 'add').mockResolvedValue({} as any);

    await dispatch.process({ data: { broadcastId: broadcast.id } } as any);

    const row = await prisma.broadcast.findUnique({ where: { id: broadcast.id } });
    expect(row?.status).toBe('failed');
    expect(row?.recipientCount).toBe(0);
  });
});
