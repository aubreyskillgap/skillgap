import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { EventsGateway } from '../src/modules/events/events.gateway';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { describeDb } from './helpers/describe-db';

describeDb('Notifications transaction serialization (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let real: NotificationsService;

  beforeAll(async () => {
    // The default harness stubs NotificationsService down to `{ create }` so the
    // Expo send and the socket emit never fire. WR-03 is about the READ paths
    // and the socket payload, so this spec delegates those to a real instance
    // built from the app's own PrismaService and a no-op gateway. The delegate
    // is resolved lazily because the app does not exist until createTestApp
    // returns.
    let instance: NotificationsService | undefined;
    app = await createTestApp({
      notificationsService: {
        create: jest.fn(),
        findAll: (...args: unknown[]) => instance!.findAll(...(args as [string, never])),
        findAllGlobal: (...args: unknown[]) => instance!.findAllGlobal(...(args as [])),
      },
    });
    prisma = app.get(PrismaService);
    real = new NotificationsService(prisma, { emitToUser: jest.fn() } as unknown as EventsGateway);
    instance = real;

    await prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });
    await app.get(SystemSettingsService).getSettings();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  it('WR-03: fee/netAmount are numbers on every notification path, not Decimal strings', async () => {
    const owner = await seedUser(prisma, { balance: 0 });
    const token = mintToken({ sub: owner.id, email: owner.email });

    const txn = await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: 10000,
        fee: 200,
        netAmount: 9800,
        type: 'withdrawal',
        status: 'success',
        reference: 'NOTIF-SERIAL-1',
      },
    });

    // Path 1: create() -> also the payload of the notification:new socket event.
    const created = await real.create(owner.id, {
      header: 'Withdrawal complete',
      info: 'Your withdrawal has been processed.',
      type: 'transactionwithdrawal',
      transactionId: txn.id,
    });

    expect(typeof created.transaction.fee).toBe('number');
    expect(typeof created.transaction.netAmount).toBe('number');
    expect(created.transaction.fee).toBe(200);
    expect(created.transaction.netAmount).toBe(9800);

    // Path 2: findAll() -> GET /notifications
    const mine = await request(app.getHttpServer())
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${token}`);

    expect(mine.status).toBe(200);
    expect(mine.body.data.data).toHaveLength(1);
    const mineRow = mine.body.data.data[0];
    expect(typeof mineRow.transaction.fee).toBe('number');
    expect(typeof mineRow.transaction.netAmount).toBe('number');
    expect(mineRow.transaction.fee).toBe(200);
    expect(mineRow.transaction.netAmount).toBe(9800);
    // The regression itself: a raw Decimal serialises to a JSON string.
    expect(mineRow.transaction.fee).not.toBe('200');
    expect(mineRow.transaction.netAmount).not.toBe('9800');

    // Path 3: findAllGlobal() -> GET /notifications/all (admin)
    const all = await request(app.getHttpServer())
      .get('/api/v1/notifications/all')
      .set('Authorization', `Bearer ${token}`);

    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(1);
    const allRow = all.body.data[0];
    expect(typeof allRow.transaction.fee).toBe('number');
    expect(typeof allRow.transaction.netAmount).toBe('number');
    expect(allRow.transaction.fee).toBe(200);
    expect(allRow.transaction.netAmount).toBe(9800);
  });

  it('WR-03: notifications without a transaction pass through untouched', async () => {
    const owner = await seedUser(prisma, { balance: 0 });
    const token = mintToken({ sub: owner.id, email: owner.email });

    await real.create(owner.id, {
      header: 'Contest started',
      info: 'A contest you follow has started.',
      type: 'contest',
    });

    const mine = await request(app.getHttpServer())
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${token}`);

    expect(mine.status).toBe(200);
    expect(mine.body.data.data).toHaveLength(1);
    expect(mine.body.data.data[0].transaction).toBeNull();
    expect(mine.body.data.data[0].header).toBe('Contest started');
  });
});
