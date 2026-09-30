import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, mockVerifySuccess, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { describeDb } from './helpers/describe-db';

const VERIFY = (reference: string) => `/api/v1/payments/verify/${reference}`;

describeDb('Payments deposit verification (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    // Pre-create the singleton settings row so concurrent first requests cannot
    // race the SystemSettingsService upsert (the race under test is deposit crediting).
    await prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });
    // Warm the in-memory settings cache so the concurrent burst never races the
    // (non-atomic) Prisma upsert on a cold cache.
    await app.get(SystemSettingsService).getSettings();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  it('deposit concurrency: two parallel verifications credit exactly once', async () => {
    const owner = await seedUser(prisma, { balance: 0 });
    const token = mintToken({ sub: owner.id, email: owner.email });
    const reference = 'DEP-CONCURRENCY-1';

    await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: 5000,
        type: 'deposit',
        status: 'pending',
        reference,
        paymentReference: reference,
      },
    });

    mockVerifySuccess(reference, 500000); // ₦5,000 in kobo

    const [a, b] = await Promise.all([
      request(app.getHttpServer()).get(VERIFY(reference)).set('Authorization', `Bearer ${token}`),
      request(app.getHttpServer()).get(VERIFY(reference)).set('Authorization', `Bearer ${token}`),
    ]);

    expect(a.status).toBe(200);
    expect(b.status).toBe(200);

    const owner2 = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(owner2!.balance).toBeCloseTo(5000, 5);

    const successCount = await prisma.transaction.count({
      where: { paymentReference: reference, status: 'success' },
    });
    expect(successCount).toBe(1);
  });

  it('deposit repeat: a second sequential verification does not re-credit', async () => {
    const owner = await seedUser(prisma, { balance: 0 });
    const token = mintToken({ sub: owner.id, email: owner.email });
    const reference = 'DEP-REPEAT-1';

    await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: 5000,
        type: 'deposit',
        status: 'pending',
        reference,
        paymentReference: reference,
      },
    });

    mockVerifySuccess(reference, 500000);

    const first = await request(app.getHttpServer())
      .get(VERIFY(reference))
      .set('Authorization', `Bearer ${token}`);
    expect(first.status).toBe(200);

    const afterFirst = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(afterFirst!.balance).toBeCloseTo(5000, 5);

    const second = await request(app.getHttpServer())
      .get(VERIFY(reference))
      .set('Authorization', `Bearer ${token}`);
    expect(second.status).toBe(200);
    // Original amount is returned — no re-credit.
    expect(second.body.data.amount).toBe(5000);

    const afterSecond = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(afterSecond!.balance).toBeCloseTo(5000, 5);

    const successCount = await prisma.transaction.count({
      where: { paymentReference: reference, status: 'success' },
    });
    expect(successCount).toBe(1);
  });

  it('deposit duplicate reference: settled row resolves first and leftovers are never credited (C3-01)', async () => {
    const owner = await seedUser(prisma, { balance: 0 });
    const token = mintToken({ sub: owner.id, email: owner.email });
    const reference = 'DEP-DUPLICATE-1';

    // A settled sibling shares the reference (paymentReference populated).
    await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: 5000,
        type: 'deposit',
        status: 'success',
        reference,
        paymentReference: reference,
      },
    });

    // A leftover pending duplicate whose paymentReference was repaired to NULL.
    await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: 5000,
        type: 'deposit',
        status: 'pending',
        reference,
        paymentReference: null,
      },
    });

    mockVerifySuccess(reference, 500000);

    const res = await request(app.getHttpServer())
      .get(VERIFY(reference))
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);

    // The settled row resolves first → no further credit.
    const owner2 = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(owner2!.balance).toBeCloseTo(0, 5);

    const successCount = await prisma.transaction.count({
      where: { reference, status: 'success' },
    });
    expect(successCount).toBe(1);

    const pendingCount = await prisma.transaction.count({
      where: { reference, status: 'pending' },
    });
    expect(pendingCount).toBe(1);
  });

  it('deposit owner: foreign and unknown references 404 while the owner is credited once', async () => {
    const ownerA = await seedUser(prisma, { balance: 0 });
    const ownerB = await seedUser(prisma, { balance: 0 });
    const tokenA = mintToken({ sub: ownerA.id, email: ownerA.email });
    const tokenB = mintToken({ sub: ownerB.id, email: ownerB.email });
    const reference = 'DEP-OWNER-1';

    await prisma.transaction.create({
      data: {
        senderId: ownerA.id,
        receiverId: ownerA.id,
        amount: 5000,
        type: 'deposit',
        status: 'pending',
        reference,
        paymentReference: reference,
      },
    });

    mockVerifySuccess(reference, 500000);

    // Foreign caller sees 404, indistinguishable from unknown (no enumeration, D-11).
    const foreign = await request(app.getHttpServer())
      .get(VERIFY(reference))
      .set('Authorization', `Bearer ${tokenB}`);
    expect(foreign.status).toBe(404);

    const unknown = await request(app.getHttpServer())
      .get(VERIFY('DEP-DOES-NOT-EXIST'))
      .set('Authorization', `Bearer ${tokenA}`);
    expect(unknown.status).toBe(404);
    expect(foreign.body.message).toBe(unknown.body.message);

    const aAfterForeign = await prisma.user.findUnique({ where: { id: ownerA.id } });
    const bAfterForeign = await prisma.user.findUnique({ where: { id: ownerB.id } });
    expect(aAfterForeign!.balance).toBeCloseTo(0, 5);
    expect(bAfterForeign!.balance).toBeCloseTo(0, 5);

    // The owner credits exactly once (never the caller).
    const ownerRes = await request(app.getHttpServer())
      .get(VERIFY(reference))
      .set('Authorization', `Bearer ${tokenA}`);
    expect(ownerRes.status).toBe(200);

    const aAfterOwner = await prisma.user.findUnique({ where: { id: ownerA.id } });
    const bAfterOwner = await prisma.user.findUnique({ where: { id: ownerB.id } });
    expect(aAfterOwner!.balance).toBeCloseTo(5000, 5);
    expect(bAfterOwner!.balance).toBeCloseTo(0, 5);

    const successCount = await prisma.transaction.count({
      where: { paymentReference: reference, status: 'success' },
    });
    expect(successCount).toBe(1);
  });

  it('deposit reference fallback: a foreign row holding paymentReference cannot shadow the caller (WR-01)', async () => {
    const caller = await seedUser(prisma, { balance: 0 });
    const foreignOwner = await seedUser(prisma, { balance: 0 });
    const token = mintToken({ sub: caller.id, email: caller.email });
    const reference = 'DEP-SHADOW-1';

    // The caller's own legitimate row: `reference` is set but `paymentReference`
    // is NULL because the 01-04 backfill repair nulled a duplicate. It therefore
    // matches ONLY on the fallback clause.
    await prisma.transaction.create({
      data: {
        senderId: caller.id,
        receiverId: caller.id,
        amount: 5000,
        type: 'deposit',
        status: 'pending',
        reference,
        paymentReference: null,
      },
    });

    // A FOREIGN pending row owns the globally-unique paymentReference and sorts
    // FIRST on [timestamp asc, id asc]. With no senderId predicate this row wins
    // the findFirst and the after-the-fact ownership check answers 404 forever,
    // stranding a deposit the caller actually paid for.
    await prisma.transaction.create({
      data: {
        senderId: foreignOwner.id,
        receiverId: foreignOwner.id,
        amount: 5000,
        type: 'deposit',
        status: 'pending',
        reference: 'DEP-SHADOW-FOREIGN',
        paymentReference: reference,
        timestamp: new Date('2020-01-01T00:00:00.000Z'),
      },
    });

    mockVerifySuccess(reference, 500000);

    const res = await request(app.getHttpServer())
      .get(VERIFY(reference))
      .set('Authorization', `Bearer ${token}`);

    // The caller's own row settles; the foreign row is neither settled nor credited.
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('success');

    const callerAfter = await prisma.user.findUnique({ where: { id: caller.id } });
    const foreignAfter = await prisma.user.findUnique({ where: { id: foreignOwner.id } });
    expect(callerAfter!.balance).toBeCloseTo(5000, 5);
    expect(foreignAfter!.balance).toBeCloseTo(0, 5);

    const rows = await prisma.transaction.findMany({
      where: { OR: [{ paymentReference: reference }, { reference }] },
      select: { senderId: true, status: true },
      orderBy: { timestamp: 'asc' },
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ senderId: foreignOwner.id, status: 'pending' });
    expect(rows[1]).toEqual({ senderId: caller.id, status: 'success' });
  });

  it('WR-05: a deposit amount with more than 2 decimal places is rejected by validation', async () => {
    const owner = await seedUser(prisma, { balance: 0 });
    const token = mintToken({ sub: owner.id, email: owner.email });

    // 1000.555 would be sent to Paystack as 100055 kobo (truncated) while the
    // ledger expects 100056, so settleDeposit would 409 forever. Reject it at
    // the DTO instead of stranding a paid deposit.
    const res = await request(app.getHttpServer())
      .post('/api/v1/payments/initialize')
      .set('Authorization', `Bearer ${token}`)
      .send({ email: owner.email, amount: 1000.555 });

    expect(res.status).toBe(400);
  });

  it('deposit amount: a gateway figure that disagrees with the ledger credits nothing (WR-02)', async () => {
    const owner = await seedUser(prisma, { balance: 0 });
    const token = mintToken({ sub: owner.id, email: owner.email });
    const reference = 'DEP-MISMATCH-1';

    await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: 5000, // the ledger gross: ₦5,000
        type: 'deposit',
        status: 'pending',
        reference,
        paymentReference: reference,
      },
    });

    // Paystack reports ₦50,000 for a reference the ledger recorded as ₦5,000.
    mockVerifySuccess(reference, 5000000);

    const res = await request(app.getHttpServer())
      .get(VERIFY(reference))
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(409);
    expect(res.body.message).toContain('Amount mismatch');

    // Nothing moved: the balance is untouched and the row is still claimable, so
    // the operator can reconcile and the user can retry once the ledger agrees.
    const after = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(after!.balance).toBeCloseTo(0, 5);

    const txn = await prisma.transaction.findFirst({ where: { reference } });
    expect(txn!.status).toBe('pending');

    // A repeat after reconciliation settles normally — the mismatch is not sticky.
    mockVerifySuccess(reference, 500000);
    const retry = await request(app.getHttpServer())
      .get(VERIFY(reference))
      .set('Authorization', `Bearer ${token}`);
    expect(retry.status).toBe(200);

    const afterRetry = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(afterRetry!.balance).toBeCloseTo(5000, 5);
  });
});
