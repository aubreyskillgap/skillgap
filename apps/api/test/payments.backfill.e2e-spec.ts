import * as fs from 'fs';
import * as path from 'path';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, mockVerifySuccess, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { describeDb } from './helpers/describe-db';

const VERIFY = (reference: string) => `/api/v1/payments/verify/${reference}`;

/**
 * Executes the hand-authored data-repair migration's SQL against the live test DB
 * so its repair branch is exercised on real duplicate rows (not a trivial pass on a
 * duplicates-free domain). The file is idempotent, so re-running it after
 * `prisma:dev:deploy` is safe, and it stays safe once the companion unique index
 * (plan 01-04 Task 4) is applied because each duplicate group is reduced to exactly
 * one non-null `paymentReference` in a single pass.
 */
async function runBackfillMigration(prisma: PrismaService): Promise<void> {
  const migrationsDir = path.resolve(__dirname, '../prisma/migrations');
  const folder = fs
    .readdirSync(migrationsDir)
    .find((entry) => entry.endsWith('_backfill_payment_reference'));
  if (!folder) throw new Error('backfill_payment_reference migration folder not found');

  const sql = fs.readFileSync(path.join(migrationsDir, folder, 'migration.sql'), 'utf8');

  // Strip full-line `--` comments before splitting so a semicolon inside a comment
  // can never split a statement in half.
  const withoutComments = sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');

  const statements = withoutComments
    .split(';')
    .map((fragment) => fragment.trim())
    .filter((fragment) => fragment.length > 0);

  for (const statement of statements) {
    await prisma.$executeRawUnsafe(statement);
  }
}

describeDb('Payments payment-reference backfill / repair (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });
  });

  afterAll(async () => {
    await cleanDatabase(prisma);
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  it('backfill repair: keeps one paymentReference per duplicate group, nulls redundant rows, leaves reference untouched, deletes nothing, skips settlement rows (C1-01)', async () => {
    const userA = await seedUser(prisma, { balance: 0 });
    const userB = await seedUser(prisma, { balance: 0 });

    // Duplicate deposit group: success must win over pending regardless of timestamp.
    const depSuccess = await prisma.transaction.create({
      data: {
        senderId: userA.id,
        receiverId: userA.id,
        amount: 1000,
        type: 'deposit',
        status: 'success',
        reference: 'C1_DUP_DEP',
        paymentReference: null,
        timestamp: new Date('2026-01-05T00:00:00Z'),
      },
    });
    const depPending = await prisma.transaction.create({
      data: {
        senderId: userA.id,
        receiverId: userA.id,
        amount: 1000,
        type: 'deposit',
        status: 'pending',
        reference: 'C1_DUP_DEP',
        paymentReference: null,
        timestamp: new Date('2026-01-01T00:00:00Z'),
      },
    });

    // Duplicate withdrawal group: both success, earliest timestamp wins.
    const wdEarly = await prisma.transaction.create({
      data: {
        senderId: userA.id,
        receiverId: userA.id,
        amount: 500,
        type: 'withdrawal',
        status: 'success',
        reference: 'C1_DUP_WD',
        paymentReference: null,
        timestamp: new Date('2026-01-02T00:00:00Z'),
      },
    });
    const wdLate = await prisma.transaction.create({
      data: {
        senderId: userA.id,
        receiverId: userA.id,
        amount: 500,
        type: 'withdrawal',
        status: 'success',
        reference: 'C1_DUP_WD',
        paymentReference: null,
        timestamp: new Date('2026-01-03T00:00:00Z'),
      },
    });

    // Unique deposit: must gain paymentReference = reference.
    const uniqDep = await prisma.transaction.create({
      data: {
        senderId: userB.id,
        receiverId: userB.id,
        amount: 2000,
        type: 'deposit',
        status: 'pending',
        reference: 'C1_UNIQ_DEP',
        paymentReference: null,
      },
    });

    // Settlement-class duplicate pair (by-design) — must not be touched.
    const settle1 = await prisma.transaction.create({
      data: {
        senderId: userA.id,
        receiverId: userB.id,
        amount: 300,
        type: 'settlement',
        status: 'success',
        reference: 'settle_C1',
        paymentReference: null,
      },
    });
    const settle2 = await prisma.transaction.create({
      data: {
        senderId: userB.id,
        receiverId: userA.id,
        amount: 300,
        type: 'settlement',
        status: 'success',
        reference: 'settle_C1',
        paymentReference: null,
      },
    });

    const before = await prisma.transaction.findMany({
      select: { id: true, reference: true, amount: true, status: true, type: true },
      orderBy: { id: 'asc' },
    });

    await runBackfillMigration(prisma);

    const after = await prisma.transaction.findMany({
      select: { id: true, reference: true, amount: true, status: true, type: true },
      orderBy: { id: 'asc' },
    });

    // Zero deletes and every non-paymentReference column byte-for-byte identical.
    expect(after.length).toBe(before.length);
    expect(after).toEqual(before);

    // Duplicate deposit group: exactly one non-null keeper = the success row.
    const depRows = await prisma.transaction.findMany({ where: { reference: 'C1_DUP_DEP' } });
    const depNonNull = depRows.filter((row) => row.paymentReference !== null);
    expect(depNonNull).toHaveLength(1);
    expect(depNonNull[0].id).toBe(depSuccess.id);
    expect(depNonNull[0].paymentReference).toBe('C1_DUP_DEP');
    const depRedundant = depRows.find((row) => row.id === depPending.id)!;
    expect(depRedundant.paymentReference).toBeNull();
    expect(depRedundant.reference).toBe('C1_DUP_DEP');
    expect(depRedundant.status).toBe('pending');
    expect(depRedundant.amount).toBe(1000);

    // Duplicate withdrawal group: earliest timestamp kept.
    const wdRows = await prisma.transaction.findMany({ where: { reference: 'C1_DUP_WD' } });
    const wdNonNull = wdRows.filter((row) => row.paymentReference !== null);
    expect(wdNonNull).toHaveLength(1);
    expect(wdNonNull[0].id).toBe(wdEarly.id);
    expect(wdNonNull[0].paymentReference).toBe('C1_DUP_WD');
    expect(wdRows.find((row) => row.id === wdLate.id)!.paymentReference).toBeNull();

    // Unique deposit backfilled.
    expect(
      (await prisma.transaction.findUnique({ where: { id: uniqDep.id } }))!.paymentReference,
    ).toBe('C1_UNIQ_DEP');

    // Settlement-class pair untouched (both rows, reference intact, paymentReference NULL).
    const settleRows = await prisma.transaction.findMany({ where: { reference: 'settle_C1' } });
    expect(settleRows).toHaveLength(2);
    expect(settleRows.map((row) => row.id).sort()).toEqual([settle1.id, settle2.id].sort());
    expect(settleRows.every((row) => row.reference === 'settle_C1')).toBe(true);
    expect(settleRows.every((row) => row.paymentReference === null)).toBe(true);
  });

  it('backfill duplicate verify: a post-repair duplicate reference credits at most once (C3-01)', async () => {
    const owner = await seedUser(prisma, { balance: 0 });
    const token = mintToken({ sub: owner.id, email: owner.email });

    // Pre-repair duplicate deposit: settled + pending share the reference, both NULL key.
    const successRow = await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: 5000,
        type: 'deposit',
        status: 'success',
        reference: 'C3_DUP_DEP',
        paymentReference: null,
      },
    });
    const pendingRow = await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: 5000,
        type: 'deposit',
        status: 'pending',
        reference: 'C3_DUP_DEP',
        paymentReference: null,
        timestamp: new Date('2026-01-01T00:00:00Z'),
      },
    });

    expect(successRow.paymentReference).toBeNull();
    expect(pendingRow.paymentReference).toBeNull();

    await runBackfillMigration(prisma);

    // Post-repair shape: success row keeps the key, pending leftover is NULL-keyed.
    const repaired = await prisma.transaction.findMany({ where: { reference: 'C3_DUP_DEP' } });
    const kept = repaired.filter((row) => row.paymentReference !== null);
    expect(kept).toHaveLength(1);
    expect(kept[0].id).toBe(successRow.id);
    expect(kept[0].paymentReference).toBe('C3_DUP_DEP');
    const leftover = repaired.find((row) => row.id === pendingRow.id)!;
    expect(leftover.paymentReference).toBeNull();
    expect(leftover.reference).toBe('C3_DUP_DEP');
    expect(leftover.status).toBe('pending');
    expect(leftover.amount).toBe(5000);

    // Paystack verify mocked to success with the seeded deposit's amount in kobo.
    mockVerifySuccess('C3_DUP_DEP', 500000);

    const beforeBalance = (await prisma.user.findUnique({ where: { id: owner.id } }))!.balance;
    const beforeSuccessCount = await prisma.transaction.count({
      where: { reference: 'C3_DUP_DEP', status: { in: ['success', 'successful'] } },
    });
    expect(beforeSuccessCount).toBe(1);

    const res = await request(app.getHttpServer())
      .get(VERIFY('C3_DUP_DEP'))
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);

    // C3-01: settled row resolves first → zero additional credit, still one success row.
    const afterBalance = (await prisma.user.findUnique({ where: { id: owner.id } }))!.balance;
    expect(afterBalance).toBeCloseTo(beforeBalance, 5);
    expect(afterBalance).toBeCloseTo(0, 5);
    expect(
      await prisma.transaction.count({
        where: { reference: 'C3_DUP_DEP', status: { in: ['success', 'successful'] } },
      }),
    ).toBe(1);

    // Replay shape: still exactly one credit.
    const replay = await request(app.getHttpServer())
      .get(VERIFY('C3_DUP_DEP'))
      .set('Authorization', `Bearer ${token}`);
    expect(replay.status).toBe(200);
    expect((await prisma.user.findUnique({ where: { id: owner.id } }))!.balance).toBeCloseTo(0, 5);
    expect(
      await prisma.transaction.count({
        where: { reference: 'C3_DUP_DEP', status: { in: ['success', 'successful'] } },
      }),
    ).toBe(1);
  });
});
