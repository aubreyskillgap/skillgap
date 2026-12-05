import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { describeDb } from './helpers/describe-db';

const TRANSFER = '/api/v1/payments/transfer';

/**
 * WR-05: internal transfers must uphold the same 2dp money contract the deposit
 * and withdrawal DTOs enforce. A fractional-kobo amount was previously accepted
 * and written to the ledger because `InternalTransferDto` had a bare `@IsNumber()`.
 */
describeDb('internal transfer validation (WR-05)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    // Pre-create the singleton settings row and warm the cache so the route does
    // not race a cold-cache upsert.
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

  it('WR-05: rejects an internal transfer with more than 2 decimal places (400)', async () => {
    const sender = await seedUser(prisma, { balance: 50000 });
    const recipient = await seedUser(prisma, { balance: 0 });
    const token = mintToken({ sub: sender.id, email: sender.email });

    const res = await request(app.getHttpServer())
      .post(TRANSFER)
      .set('Authorization', `Bearer ${token}`)
      .send({ recipientId: recipient.id, amount: 100.555 });

    expect(res.status).toBe(400);

    const after = await prisma.user.findUnique({ where: { id: sender.id } });
    expect(after!.balance).toBeCloseTo(50000, 5); // nothing debited
  });

  it('WR-05: a 2dp internal transfer moves exactly the amount', async () => {
    const sender = await seedUser(prisma, { balance: 50000 });
    const recipient = await seedUser(prisma, { balance: 0 });
    const token = mintToken({ sub: sender.id, email: sender.email });

    const res = await request(app.getHttpServer())
      .post(TRANSFER)
      .set('Authorization', `Bearer ${token}`)
      .send({ recipientId: recipient.id, amount: 100.55 });

    expect(res.status).toBe(201);

    const senderAfter = await prisma.user.findUnique({ where: { id: sender.id } });
    const recipientAfter = await prisma.user.findUnique({ where: { id: recipient.id } });
    expect(senderAfter!.balance).toBeCloseTo(49899.45, 5);
    expect(recipientAfter!.balance).toBeCloseTo(100.55, 5);
  });
});
