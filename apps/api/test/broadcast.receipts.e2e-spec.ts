import { INestApplication } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, seedUser } from './helpers/db';
import { describeDb } from './helpers/describe-db';
import { PrismaService } from '../src/prisma/prisma.service';
import { DispatchBroadcastProcessor } from '../src/modules/broadcast/processors/dispatch-broadcast.processor';
import { SendBatchProcessor } from '../src/modules/broadcast/processors/send-batch.processor';
import {
  CheckReceiptsProcessor,
  MAX_SWEEPS,
} from '../src/modules/broadcast/processors/check-receipts.processor';

/**
 * NOTF-02 delivery/receipt e2e (05-05 Task 3): ticket→recipient index mapping,
 * `DeviceNotRegistered` pruning, status finalization, retry idempotency, the
 * persisted sweep counter, backlog-vs-exhausted cutoff, and the final-failure
 * handler. Processors are driven directly with synthetic jobs and the queues are
 * spied so no real jobs are enqueued (the in-process workers would otherwise
 * consume them nondeterministically).
 */
describeDb('Broadcast receipts (e2e) — NOTF-02', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dispatch: DispatchBroadcastProcessor;
  let sendBatch: SendBatchProcessor;
  let checkReceipts: CheckReceiptsProcessor;
  let pushBatchQueue: Queue;
  let pushReceiptQueue: Queue;
  let expo: any;

  const okTicket = (to: string) => ({ status: 'ok', id: `receipt-${to}` });

  beforeAll(async () => {
    expo = {
      sendBatch: jest.fn(async (messages: any[]) =>
        messages.map((m) => {
          if (m.to === 'ExponentPushToken[dead]') {
            return {
              status: 'error',
              details: { error: 'DeviceNotRegistered' },
              message: 'not registered',
            };
          }
          if (m.to === 'ExponentPushToken[bad]') {
            return {
              status: 'error',
              details: { error: 'MessageTooBig' },
              message: 'too big',
            };
          }
          return okTicket(m.to);
        }),
      ),
      chunkPushNotifications: (messages: unknown[]) => [messages],
      chunkPushNotificationReceiptIds: (ids: unknown[]) => [ids],
      getReceipts: jest.fn(async (ids: string[]) =>
        Object.fromEntries(ids.map((id) => [id, { status: 'ok', id }])),
      ),
      isExpoPushToken: (token: string) =>
        token.startsWith('ExpoPushToken[') ||
        token.startsWith('ExponentPushToken['),
    };

    app = await createTestApp({ expoPushService: expo });
    prisma = app.get(PrismaService);
    dispatch = app.get(DispatchBroadcastProcessor);
    sendBatch = app.get(SendBatchProcessor);
    checkReceipts = app.get(CheckReceiptsProcessor);
    pushBatchQueue = app.get<Queue>(getQueueToken('push-batch'));
    pushReceiptQueue = app.get<Queue>(getQueueToken('push-receipts'));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    jest.restoreAllMocks();
    await cleanDatabase(prisma);
    expo.sendBatch.mockClear();
    expo.getReceipts.mockClear();
  });

  const spyQueues = () => {
    const addBulk = jest.spyOn(pushBatchQueue, 'addBulk').mockResolvedValue([] as any);
    const addReceipt = jest
      .spyOn(pushReceiptQueue, 'add')
      .mockResolvedValue({} as any);
    return { addBulk, addReceipt };
  };

  const seedRecipients = async (tokens: string[]) => {
    const admin = await seedUser(prisma);
    const users = [];
    for (const token of tokens) {
      const u = await seedUser(prisma);
      await prisma.pushToken.create({ data: { userId: u.id, token } });
      users.push(u);
    }
    const broadcast = await prisma.broadcast.create({
      data: {
        title: 'Hello',
        body: 'World',
        segment: 'all',
        status: 'scheduled',
        createdById: admin.id,
      },
    });
    return { admin, users, broadcast };
  };

  const dispatchJob = (broadcastId: string) =>
    ({ data: { broadcastId } }) as any;

  it('maps tickets by index, prunes DeviceNotRegistered, and finalizes partial', async () => {
    const { broadcast } = await seedRecipients([
      'ExponentPushToken[ok]',
      'ExponentPushToken[dead]',
      'ExponentPushToken[bad]',
    ]);
    const { addBulk } = spyQueues();

    await dispatch.process(dispatchJob(broadcast.id));

    const rows = await prisma.broadcastRecipient.findMany({
      where: { broadcastId: broadcast.id },
      orderBy: { createdAt: 'asc' },
    });
    const batchData = addBulk.mock.calls[0][0][0].data;
    expect(batchData.recipientIds.sort()).toEqual(rows.map((r) => r.id).sort());

    const sent = await prisma.broadcastRecipient.findMany({
      where: { broadcastId: broadcast.id, id: { in: batchData.recipientIds } },
    });
    await sendBatch.process({
      data: {
        broadcastId: broadcast.id,
        recipientIds: batchData.recipientIds,
        batchIndex: 0,
      },
    } as any);

    const after = await prisma.broadcastRecipient.findMany({
      where: { broadcastId: broadcast.id },
    });
    const okRow = after.find((r) => r.token === 'ExponentPushToken[ok]');
    const deadRow = after.find((r) => r.token === 'ExponentPushToken[dead]');
    const badRow = after.find((r) => r.token === 'ExponentPushToken[bad]');

    expect(okRow?.status).toBe('sent');
    expect(okRow?.receiptId).toBe('receipt-ExponentPushToken[ok]');
    expect(deadRow?.status).toBe('pruned');
    expect(badRow?.status).toBe('failed');
    expect(badRow?.error).toBe('too big');
    expect(await prisma.pushToken.count({ where: { token: 'ExponentPushToken[dead]' } })).toBe(0);
    void sent;

    await checkReceipts.process({ data: { broadcastId: broadcast.id, sweepCount: 0 } } as any);

    const fresh = await prisma.broadcast.findUnique({ where: { id: broadcast.id } });
    expect(fresh?.status).toBe('partial');
  });

  it('is idempotent across a retried dispatch and re-reads the same persisted ids', async () => {
    const { broadcast } = await seedRecipients([
      'ExponentPushToken[a]',
      'ExponentPushToken[b]',
    ]);
    const { addBulk } = spyQueues();

    await dispatch.process(dispatchJob(broadcast.id));
    const firstIds = addBulk.mock.calls[0][0][0].data.recipientIds.slice().sort();

    await dispatch.process(dispatchJob(broadcast.id));
    const secondIds = addBulk.mock.calls[1][0][0].data.recipientIds.slice().sort();

    expect(secondIds).toEqual(firstIds);
    expect(await prisma.broadcastRecipient.count({ where: { broadcastId: broadcast.id } })).toBe(2);
  });

  it('sets Broadcast.status to sending at fan-out start', async () => {
    const { broadcast } = await seedRecipients(['ExponentPushToken[a]']);
    spyQueues();

    await dispatch.process(dispatchJob(broadcast.id));

    const fresh = await prisma.broadcast.findUnique({ where: { id: broadcast.id } });
    expect(fresh?.status).toBe('sending');
  });

  it('leaves an omitted receipt unresolved and re-enqueues with an incremented sweepCount', async () => {
    const { broadcast } = await seedRecipients(['ExponentPushToken[a]']);
    const { addBulk, addReceipt } = spyQueues();

    await dispatch.process(dispatchJob(broadcast.id));
    const recipientIds = addBulk.mock.calls[0][0][0].data.recipientIds;
    await sendBatch.process({ data: { broadcastId: broadcast.id, recipientIds, batchIndex: 0 } } as any);

    expo.getReceipts.mockResolvedValueOnce({}); // omits the requested id
    await checkReceipts.process({ data: { broadcastId: broadcast.id, sweepCount: 0 } } as any);

    const row = await prisma.broadcastRecipient.findFirst({
      where: { broadcastId: broadcast.id },
    });
    expect(row?.receiptCheckedAt).toBeNull();

    expect(addReceipt).toHaveBeenCalled();
    const call = addReceipt.mock.calls.find((c) => c[1]?.sweepCount === 1);
    expect(call).toBeDefined();
  });

  it('finalizes ticketed-but-unconfirmed rows as sent at MAX_SWEEPS once the batch queue is drained', async () => {
    const { broadcast } = await seedRecipients(['ExponentPushToken[a]']);
    const { addBulk } = spyQueues();
    jest.spyOn(pushBatchQueue, 'getJobs').mockResolvedValue([] as any);

    await dispatch.process(dispatchJob(broadcast.id));
    const recipientIds = addBulk.mock.calls[0][0][0].data.recipientIds;
    await sendBatch.process({ data: { broadcastId: broadcast.id, recipientIds, batchIndex: 0 } } as any);

    expo.getReceipts.mockResolvedValue({});
    await checkReceipts.process({
      data: { broadcastId: broadcast.id, sweepCount: MAX_SWEEPS },
    } as any);

    const row = await prisma.broadcastRecipient.findFirst({
      where: { broadcastId: broadcast.id },
    });
    // A ticketed-but-unconfirmed row was accepted by Expo; at the cutoff it is
    // finalized as delivered (`sent` with `receiptCheckedAt` stamped), not failed
    // (WR-05 -> WR-10).
    expect(row?.status).toBe('sent');
    expect(row?.receiptCheckedAt).not.toBeNull();
  });

  it('marks a batch\'s queued rows failed when its attempts are exhausted', async () => {
    const { broadcast } = await seedRecipients(['ExponentPushToken[a]']);
    spyQueues();
    await dispatch.process(dispatchJob(broadcast.id));

    const row = await prisma.broadcastRecipient.findFirst({
      where: { broadcastId: broadcast.id },
    });

    await sendBatch.onFailed(
      {
        data: {
          broadcastId: broadcast.id,
          recipientIds: [row!.id],
          batchIndex: 0,
        },
        attemptsMade: 3,
        opts: { attempts: 3 },
      } as any,
      new Error('boom'),
    );

    const fresh = await prisma.broadcastRecipient.findUnique({
      where: { id: row!.id },
    });
    expect(fresh?.status).toBe('failed');
    expect(fresh?.error).toBe('send-batch exhausted');
  });

  it('schedules a successor sweep while rows are still queued (pre-fan-out convergence)', async () => {
    const admin = await seedUser(prisma);
    const broadcast = await prisma.broadcast.create({
      data: {
        title: 'Hello',
        body: 'World',
        segment: 'all',
        status: 'sending',
        createdById: admin.id,
      },
    });
    const u = await seedUser(prisma);
    await prisma.broadcastRecipient.create({
      data: { broadcastId: broadcast.id, userId: u.id, token: 'ExponentPushToken[q]', status: 'queued' },
    });
    const { addReceipt } = spyQueues();
    jest.spyOn(pushBatchQueue, 'getJobs').mockResolvedValue([] as any);

    await checkReceipts.process({ data: { broadcastId: broadcast.id, sweepCount: 0 } } as any);

    expect(addReceipt.mock.calls.find((c) => c[1]?.sweepCount === 1)).toBeDefined();

    await checkReceipts.process({
      data: { broadcastId: broadcast.id, sweepCount: MAX_SWEEPS },
    } as any);

    const row = await prisma.broadcastRecipient.findFirst({
      where: { broadcastId: broadcast.id },
    });
    expect(row?.status).toBe('failed');
    expect(row?.error).toBe('send-incomplete');
  });

  it('does not force-fail queued rows at the cutoff while the batch queue is backlogged', async () => {
    const admin = await seedUser(prisma);
    const broadcast = await prisma.broadcast.create({
      data: {
        title: 'Hello',
        body: 'World',
        segment: 'all',
        status: 'sending',
        createdById: admin.id,
      },
    });
    const u = await seedUser(prisma);
    await prisma.broadcastRecipient.create({
      data: { broadcastId: broadcast.id, userId: u.id, token: 'ExponentPushToken[q]', status: 'queued' },
    });
    const { addReceipt } = spyQueues();
    jest
      .spyOn(pushBatchQueue, 'getJobs')
      .mockResolvedValue([{ data: { broadcastId: broadcast.id } }] as any);

    await checkReceipts.process({
      data: { broadcastId: broadcast.id, sweepCount: MAX_SWEEPS },
    } as any);

    const row = await prisma.broadcastRecipient.findFirst({
      where: { broadcastId: broadcast.id },
    });
    expect(row?.status).toBe('queued');
    const fresh = await prisma.broadcast.findUnique({ where: { id: broadcast.id } });
    expect(fresh?.status).toBe('sending');
    expect(addReceipt).toHaveBeenCalled();
  });
});
