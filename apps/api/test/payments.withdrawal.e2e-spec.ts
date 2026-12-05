import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as crypto from 'crypto';
import { CommissionType } from '@skillgap/prisma';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, mockPaystackFetch, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { describeDb } from './helpers/describe-db';

const WITHDRAW = '/api/v1/payments/withdraw';

const withdrawalDto = (amount: number) => ({
  amount,
  bankCode: '058',
  accountNumber: '0123456789',
  bankName: 'Test Bank',
  accountName: 'Test User',
});

/**
 * Canned happy Paystack responses. A guard-rejected withdrawal must return 400
 * WITHOUT reaching Paystack — so the mock succeeds and a 400 can only come from
 * the fee/limit guards.
 */
function mockHappyPaystack() {
  return mockPaystackFetch((url) => {
    if (url.includes('/balance')) {
      return { body: { status: true, data: [{ currency: 'NGN', balance: 100000000 }] } };
    }
    if (url.includes('/transfer')) {
      return { body: { status: true, data: { transfer_code: 'TRF_LIMITS_1', status: 'pending' } } };
    }
    return { status: 404, body: { status: false, message: 'Not found' } };
  });
}

/**
 * FIX-01 withdrawal limits + fee persistence (D-02/D-03/D-17/D-18, C1-02).
 * Boots the real AppModule against DATABASE_URL_TEST with Paystack fetch mocked.
 */
describeDb('withdrawal limits', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let settingsService: SystemSettingsService;
  let fetchMock: jest.Mock;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    settingsService = app.get(SystemSettingsService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
    fetchMock = mockHappyPaystack();
    // Locked D-02a rate: 2% percentage, with the schema-default limits.
    await settingsService.updateSettings({
      withdrawCommission: 2,
      withdrawCommissionType: CommissionType.percentage,
      minWithdrawal: 1000,
      maxWithdrawal: 500000,
    });
  });

  it('withdrawal limits: rejects a fee >= the requested amount with 400', async () => {
    await settingsService.updateSettings({
      withdrawCommission: 100000,
      withdrawCommissionType: CommissionType.fixed,
    });

    const owner = await seedUser(prisma, { balance: 100000 });
    const token = mintToken({ sub: owner.id, email: owner.email });

    const res = await request(app.getHttpServer())
      .post(WITHDRAW)
      .set('Authorization', `Bearer ${token}`)
      .send(withdrawalDto(1000));

    expect(res.status).toBe(400);
  });

  it('withdrawal limits: rejects net < minWithdrawal at the 2% rate (C1-02 boundary)', async () => {
    const owner = await seedUser(prisma, { balance: 100000 });
    const token = mintToken({ sub: owner.id, email: owner.email });

    // gross 1000 -> fee 20.00 -> net 980.00 < minWithdrawal 1000
    const res = await request(app.getHttpServer())
      .post(WITHDRAW)
      .set('Authorization', `Bearer ${token}`)
      .send(withdrawalDto(1000));

    expect(res.status).toBe(400);

    const still = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(still!.balance).toBeCloseTo(100000, 5);
  });

  it('withdrawal limits: rejects a gross below the minimum with 400', async () => {
    const owner = await seedUser(prisma, { balance: 100000 });
    const token = mintToken({ sub: owner.id, email: owner.email });

    const res = await request(app.getHttpServer())
      .post(WITHDRAW)
      .set('Authorization', `Bearer ${token}`)
      .send(withdrawalDto(500));

    expect(res.status).toBe(400);
  });

  it('withdrawal limits: rejects a gross above the maximum with 400', async () => {
    const owner = await seedUser(prisma, { balance: 1000000 });
    const token = mintToken({ sub: owner.id, email: owner.email });

    const res = await request(app.getHttpServer())
      .post(WITHDRAW)
      .set('Authorization', `Bearer ${token}`)
      .send(withdrawalDto(600000));

    expect(res.status).toBe(400);
  });

  it('withdrawal limits: a valid withdrawal debits gross, transfers net kobo, and returns numbers', async () => {
    const owner = await seedUser(prisma, { balance: 50000 });
    const token = mintToken({ sub: owner.id, email: owner.email });

    // Pre-save the recipient so no Paystack recipient call is needed.
    await prisma.bankAccount.create({
      data: {
        userId: owner.id,
        accountNumber: '0123456789',
        accountName: 'Test User',
        bankCode: '058',
        bankName: 'Test Bank',
        recipientCode: 'RCP_TEST_1',
      },
    });

    const fetchMock = mockHappyPaystack();

    const res = await request(app.getHttpServer())
      .post(WITHDRAW)
      .set('Authorization', `Bearer ${token}`)
      .send(withdrawalDto(10000));

    expect(res.status).toBe(201);

    // Additive gross/fee/net as JSON numbers (never Decimal strings).
    expect(res.body.data.amount).toBe(10000);
    expect(res.body.data.fee).toBe(200);
    expect(res.body.data.netAmount).toBe(9800);
    expect(typeof res.body.data.fee).toBe('number');
    expect(typeof res.body.data.netAmount).toBe('number');

    // Balance debited by the GROSS.
    const after = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(after!.balance).toBeCloseTo(40000, 5);

    // Persisted: amount = gross, fee/net populated.
    const txn = await prisma.transaction.findFirst({
      where: { reference: 'TRF_LIMITS_1', type: 'withdrawal' },
    });
    expect(txn).not.toBeNull();
    expect(txn!.amount).toBe(10000);
    expect(Number(txn!.fee)).toBeCloseTo(200, 5);
    expect(Number(txn!.netAmount)).toBeCloseTo(9800, 5);

    // Paid out the NET in integer kobo.
    const transferCall = fetchMock.mock.calls.find(
      ([url]) => String(url) === 'https://api.paystack.co/transfer',
    );
    expect(transferCall).toBeDefined();
    const transferBody = JSON.parse((transferCall as any)[1].body);
    expect(transferBody.amount).toBe(980000);
  });
});

/**
 * FIX-01 / D-05 refund on transfer.failed / transfer.reversed (OQ-3).
 * A replayed webhook (Paystack retries up to 72h) must refund the full gross
 * exactly once. The route is @Public() but signature-checked, so the test signs
 * the raw body with the same secret the app reads from settings.
 */
describeDb('withdrawal refund', () => {
  const PAYSTACK_SECRET = 'test-paystack-secret';
  const WEBHOOK = '/api/v1/payments/webhook';

  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    // Deterministic (unencrypted, colon-free) secret for signing the webhook.
    await prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: { paystackSecretKey: PAYSTACK_SECRET },
      create: { id: 'default', paystackSecretKey: PAYSTACK_SECRET },
    });
    await app.get(SystemSettingsService).getSettings();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  function signedRequest(event: string, transferCode: string) {
    const payload = { event, data: { transfer_code: transferCode, status: 'failed' } };
    const rawBody = JSON.stringify(payload);
    const signature = crypto.createHmac('sha512', PAYSTACK_SECRET).update(rawBody).digest('hex');
    return { rawBody, signature };
  }

  it('WR-06: a withdrawal amount with more than 2 decimal places is rejected by validation', async () => {
    const owner = await seedUser(prisma, { balance: 50000 });
    const token = mintToken({ sub: owner.id, email: owner.email });

    // 1000.555 would derive a fractional kobo net that cannot match the rounded
    // Decimal(14,2) ledger row. Reject it at the DTO.
    const res = await request(app.getHttpServer())
      .post(WITHDRAW)
      .set('Authorization', `Bearer ${token}`)
      .send({ ...withdrawalDto(1000), amount: 1000.555 });

    expect(res.status).toBe(400);

    const after = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(after!.balance).toBeCloseTo(50000, 5); // nothing debited
  });

  it('withdrawal refund: a replayed transfer.failed refunds the full gross exactly once', async () => {
    const owner = await seedUser(prisma, { balance: 0 }); // balance already debited at initiate
    const reference = 'TRF-REFUND-1';
    const gross = 1000;

    await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: gross,
        fee: 20,
        netAmount: 980,
        type: 'withdrawal',
        status: 'pending',
        reference,
      },
    });

    const { rawBody, signature } = signedRequest('transfer.failed', reference);

    const post = () =>
      request(app.getHttpServer())
        .post(WEBHOOK)
        .set('x-paystack-signature', signature)
        .set('Content-Type', 'application/json')
        .send(rawBody);

    const first = await post();
    expect(first.status).toBe(201);
    expect(first.body.data.received).toBe(true);

    const afterFirst = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(afterFirst!.balance).toBeCloseTo(gross, 5);

    // Replay the identical webhook — the guarded transition must not refund again.
    const second = await post();
    expect(second.status).toBe(201);

    const afterSecond = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(afterSecond!.balance).toBeCloseTo(gross, 5); // refunded exactly once

    const txn = await prisma.transaction.findFirst({ where: { reference, type: 'withdrawal' } });
    expect(txn!.status).toBe('failed');
  });

  it('withdrawal refund: type-scoped lookup ignores a deposit reference (C2-02)', async () => {
    const owner = await seedUser(prisma, { balance: 0 });
    const reference = 'DEP-NOT-A-WITHDRAWAL';

    // A deposit row sharing the reference must never be refunded as a withdrawal.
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

    const { rawBody, signature } = signedRequest('transfer.failed', reference);

    const res = await request(app.getHttpServer())
      .post(WEBHOOK)
      .set('x-paystack-signature', signature)
      .set('Content-Type', 'application/json')
      .send(rawBody);

    expect(res.status).toBe(201);

    const after = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(after!.balance).toBeCloseTo(0, 5);

    const txn = await prisma.transaction.findFirst({ where: { reference } });
    expect(txn!.status).toBe('pending'); // untouched
  });

  /**
   * WR-03: an indeterminate initiation leaves the row `pending` with no
   * `transfer_code` captured. The stable idempotency key is sent to Paystack as
   * the transfer reference and echoed back, so a webhook can still resolve the
   * stalled row instead of stranding the debit.
   */
  it('WR-03: a transfer.success webhook resolves a stalled row by its stable reference', async () => {
    const owner = await seedUser(prisma, { balance: 0 }); // debited at initiation
    const stableRef = 'WD_STALLED_REF_1';

    await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: 1000,
        fee: 20,
        netAmount: 980,
        type: 'withdrawal',
        status: 'pending',
        reference: null,
        paymentReference: stableRef,
      },
    });

    const payload = {
      event: 'transfer.success',
      data: { transfer_code: 'TRF_NEVER_CAPTURED', reference: stableRef, status: 'success' },
    };
    const rawBody = JSON.stringify(payload);
    const signature = crypto.createHmac('sha512', PAYSTACK_SECRET).update(rawBody).digest('hex');

    const res = await request(app.getHttpServer())
      .post(WEBHOOK)
      .set('x-paystack-signature', signature)
      .set('Content-Type', 'application/json')
      .send(rawBody);

    expect(res.status).toBe(201);
    expect(res.body.data.received).toBe(true);

    const txn = await prisma.transaction.findFirst({ where: { paymentReference: stableRef } });
    expect(txn!.status).toBe('success');

    // Success moves no money: the gross was debited at initiation.
    const after = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(after!.balance).toBeCloseTo(0, 5);
  });

  /**
   * CR-03: Paystack can claw back a transfer it already reported as successful,
   * and `transfer.reversed` is the LAST event anyone sees for that transfer. The
   * previous `status: 'pending'` guard matched 0 rows, acknowledged the webhook
   * (so it was never retried) and left the user permanently debited.
   */
  it('CR-03: transfer.reversed AFTER transfer.success refunds the full gross exactly once', async () => {
    const owner = await seedUser(prisma, { balance: 0 }); // debited at initiate
    const reference = 'TRF-REVERSED-AFTER-SUCCESS';
    const gross = 1000;

    await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: gross,
        fee: 20,
        netAmount: 980,
        type: 'withdrawal',
        status: 'pending',
        reference,
      },
    });

    const post = (event: string) => {
      const { rawBody, signature } = signedRequest(event, reference);
      return request(app.getHttpServer())
        .post(WEBHOOK)
        .set('x-paystack-signature', signature)
        .set('Content-Type', 'application/json')
        .send(rawBody);
    };

    // Paystack first reports the transfer as delivered...
    const success = await post('transfer.success');
    expect(success.status).toBe(201);

    const afterSuccess = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(afterSuccess!.balance).toBeCloseTo(0, 5); // still debited

    const settled = await prisma.transaction.findFirst({ where: { reference, type: 'withdrawal' } });
    expect(settled!.status).toBe('success');

    // ...then claws it back. This MUST refund.
    const reversed = await post('transfer.reversed');
    expect(reversed.status).toBe(201);
    expect(reversed.body.data.received).toBe(true);

    const afterReversal = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(afterReversal!.balance).toBeCloseTo(gross, 5); // full gross back

    const reverted = await prisma.transaction.findFirst({ where: { reference, type: 'withdrawal' } });
    expect(reverted!.status).toBe('reversed');

    // Replay must not refund a second time.
    const replay = await post('transfer.reversed');
    expect(replay.status).toBe(201);

    const afterReplay = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(afterReplay!.balance).toBeCloseTo(gross, 5);
  });

  it('CR-03: transfer.reversed AFTER transfer.failed does not refund twice', async () => {
    const owner = await seedUser(prisma, { balance: 0 });
    const reference = 'TRF-REVERSED-AFTER-FAILED';
    const gross = 1000;

    await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: gross,
        fee: 20,
        netAmount: 980,
        type: 'withdrawal',
        status: 'pending',
        reference,
      },
    });

    const post = (event: string) => {
      const { rawBody, signature } = signedRequest(event, reference);
      return request(app.getHttpServer())
        .post(WEBHOOK)
        .set('x-paystack-signature', signature)
        .set('Content-Type', 'application/json')
        .send(rawBody);
    };

    expect((await post('transfer.failed')).status).toBe(201);

    const afterFailed = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(afterFailed!.balance).toBeCloseTo(gross, 5);

    // The already-terminal `failed` row must NOT absorb a second refund.
    expect((await post('transfer.reversed')).status).toBe(201);

    const afterReversed = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(afterReversed!.balance).toBeCloseTo(gross, 5);

    const txn = await prisma.transaction.findFirst({ where: { reference, type: 'withdrawal' } });
    expect(txn!.status).toBe('failed'); // terminal status preserved
  });

  /**
   * WR-01: a transfer that reached `success` cannot subsequently *fail* -- it
   * can only be reversed. The shared `['pending', 'success']` guard let a
   * duplicated/out-of-order `transfer.failed` (Paystack retries for 72h) credit
   * the full gross back and rewrite a settled payout as `failed`.
   */
  it('WR-01: transfer.failed AFTER transfer.success does not refund or regress the payout', async () => {
    const owner = await seedUser(prisma, { balance: 0 }); // debited at initiate
    const reference = 'TRF-FAILED-AFTER-SUCCESS';
    const gross = 1000;

    await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: gross,
        fee: 20,
        netAmount: 980,
        type: 'withdrawal',
        status: 'pending',
        reference,
      },
    });

    const post = (event: string) => {
      const { rawBody, signature } = signedRequest(event, reference);
      return request(app.getHttpServer())
        .post(WEBHOOK)
        .set('x-paystack-signature', signature)
        .set('Content-Type', 'application/json')
        .send(rawBody);
    };

    // Paystack reports the transfer delivered...
    expect((await post('transfer.success')).status).toBe(201);
    const settled = await prisma.transaction.findFirst({ where: { reference, type: 'withdrawal' } });
    expect(settled!.status).toBe('success');

    // ...then a duplicate/out-of-order `transfer.failed` arrives. It must NOT
    // credit an unbacked balance or regress the settled row.
    expect((await post('transfer.failed')).status).toBe(201);

    const afterFailed = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(afterFailed!.balance).toBeCloseTo(0, 5); // no refund

    const still = await prisma.transaction.findFirst({ where: { reference, type: 'withdrawal' } });
    expect(still!.status).toBe('success'); // not rewritten as failed
  });
});

/**
 * WR-04: the transfer.success transition must be a guarded conditional UPDATE.
 *
 * Both this webhook branch and finalizeWithdrawal resolved the row with
 * `status: 'pending'` and then wrote with an unconditional `update({ where: { id } })`,
 * so a sequential replay was already blocked by the lookup but two CONCURRENT
 * deliveries both read 'pending' before either wrote -- and both then sent the
 * in-app notification and the transaction-alert email. Paystack retries
 * webhooks for up to 72h, so that interleaving is routine, not theoretical.
 *
 * Observable stubs are injected so the fan-out itself can be counted.
 */
describeDb('withdrawal success transition (WR-04)', () => {
  const PAYSTACK_SECRET = 'test-paystack-secret-wr04';
  const WEBHOOK = '/api/v1/payments/webhook';

  let app: INestApplication;
  let prisma: PrismaService;
  const queueMail = jest.fn();
  const notify = jest.fn();

  beforeAll(async () => {
    app = await createTestApp({
      notificationsService: { create: notify },
      mailService: { queueMail },
    });
    prisma = app.get(PrismaService);
    await prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: { paystackSecretKey: PAYSTACK_SECRET },
      create: { id: 'default', paystackSecretKey: PAYSTACK_SECRET },
    });
    await app.get(SystemSettingsService).getSettings();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
    queueMail.mockClear();
    notify.mockClear();
  });

  /**
   * Force the interleaving the guard exists for.
   *
   * Two concurrent HTTP requests do NOT reliably race here -- the event loop
   * and the Prisma connection pool tend to let request 1 finish its
   * read-modify-write before request 2's read lands, so the buggy version passes
   * an unguarded test. Holding the first two `findFirst` results open forces
   * both deliveries to observe `status: 'pending'` before either writes, which
   * is exactly the window Paystack's 72h retry window makes routine.
   */
  function holdBothReaders() {
    const delegate = prisma.transaction as unknown as { findFirst: (...a: unknown[]) => Promise<unknown> };
    const original = delegate.findFirst.bind(delegate);
    let held = 0;
    jest
      .spyOn(delegate, 'findFirst')
      .mockImplementation(async (...args: unknown[]) => {
        const row = await original(...args);
        if (held < 2) {
          held += 1;
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        return row;
      });
  }

  it('concurrent transfer.success deliveries notify and email exactly once', async () => {
    const owner = await seedUser(prisma, { balance: 0 }); // already debited at initiate
    const reference = 'TRF-RACE-1';
    const gross = 1000;

    await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: gross,
        fee: 20,
        netAmount: 980,
        type: 'withdrawal',
        status: 'pending',
        reference,
      },
    });

    holdBothReaders();

    const post = () => {
      const rawBody = JSON.stringify({
        event: 'transfer.success',
        data: { transfer_code: reference, status: 'success' },
      });
      const signature = crypto.createHmac('sha512', PAYSTACK_SECRET).update(rawBody).digest('hex');
      return request(app.getHttpServer())
        .post(WEBHOOK)
        .set('x-paystack-signature', signature)
        .set('Content-Type', 'application/json')
        .send(rawBody);
    };

    // Two deliveries racing for the same transition, as Paystack's 72h retry
    // window makes routine.
    const responses = await Promise.all([post(), post()]);
    for (const r of responses) expect(r.status).toBe(201);

    // Exactly-once fan-out is the assertion: the loser of the conditional
    // UPDATE acknowledges and sends nothing.
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0][1]).toMatchObject({ header: 'Withdrawal successful' });
    expect(queueMail).toHaveBeenCalledTimes(1);
    expect(queueMail.mock.calls[0][0].subject).toBe('Withdrawal Alert: Successful');

    const txn = await prisma.transaction.findFirst({ where: { reference, type: 'withdrawal' } });
    expect(txn!.status).toBe('success');

    // The gross was debited at initiation; success moves no money.
    const after = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(after!.balance).toBeCloseTo(0, 5);

    jest.restoreAllMocks();
  });
});

/**
 * WR-08 / WR-03: database-backed coverage for the withdrawal money paths.
 *
 * The deposit side already fires two parallel verifications against Postgres
 * (payments.deposit.e2e-spec.ts). The withdrawal side had none: concurrency and
 * idempotency were only exercised through mocks, and the P2002 mock threw before
 * the transaction callback so the debit was never applied and never rolled back.
 * This block boots its own app so the route's 5/min throttle starts fresh and
 * every request here stays under the limit.
 */
describeDb('withdrawal concurrency & idempotency (WR-08, WR-03)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let settingsService: SystemSettingsService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    settingsService = app.get(SystemSettingsService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
    // 0% fee so gross === net and the arithmetic stays trivial.
    await settingsService.updateSettings({
      withdrawCommission: 0,
      withdrawCommissionType: CommissionType.percentage,
      minWithdrawal: 1000,
      maxWithdrawal: 500000,
    });
    mockHappyPaystack();
  });

  const saveRecipient = (userId: string, recipientCode: string) =>
    prisma.bankAccount.create({
      data: {
        userId,
        accountNumber: '0123456789',
        accountName: 'Test User',
        bankCode: '058',
        bankName: 'Test Bank',
        recipientCode,
      },
    });

  it('WR-08: two parallel withdrawals cannot overdraw the balance', async () => {
    const owner = await seedUser(prisma, { balance: 5000 });
    const token = mintToken({ sub: owner.id, email: owner.email });
    await saveRecipient(owner.id, 'RCP_CONC_1');

    // gross 5000 against a 5000 balance: exactly one can win the atomic guard.
    const send = () =>
      request(app.getHttpServer())
        .post(WITHDRAW)
        .set('Authorization', `Bearer ${token}`)
        .send(withdrawalDto(5000));

    const [a, b] = await Promise.all([send(), send()]);
    expect([a.status, b.status].sort()).toEqual([201, 400]);

    const after = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(after!.balance).toBeCloseTo(0, 5); // never negative

    const rows = await prisma.transaction.count({
      where: { senderId: owner.id, type: 'withdrawal' },
    });
    expect(rows).toBe(1); // the loser's debit rolled back
  });

  it('WR-08: an idempotency-key replay creates one row and one transfer', async () => {
    const owner = await seedUser(prisma, { balance: 50000 });
    const token = mintToken({ sub: owner.id, email: owner.email });
    await saveRecipient(owner.id, 'RCP_REPLAY_1');

    const fetchMock = mockHappyPaystack();
    const body = { ...withdrawalDto(10000), idempotencyKey: 'replay-key-1' };

    const first = await request(app.getHttpServer())
      .post(WITHDRAW)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
    const second = await request(app.getHttpServer())
      .post(WITHDRAW)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    // The replay returns the original withdrawal, not a new one.
    expect(second.body.data.transactionId).toBe(first.body.data.transactionId);

    const rows = await prisma.transaction.count({
      where: { senderId: owner.id, type: 'withdrawal' },
    });
    expect(rows).toBe(1);

    const transfers = fetchMock.mock.calls.filter(
      ([url]) => String(url) === 'https://api.paystack.co/transfer',
    );
    expect(transfers).toHaveLength(1);

    const after = await prisma.user.findUnique({ where: { id: owner.id } });
    expect(after!.balance).toBeCloseTo(40000, 5); // debited exactly once
  });

  it('WR-03: a client idempotency key owned by another account is rejected with 409', async () => {
    const ownerA = await seedUser(prisma, { balance: 50000 });
    const ownerB = await seedUser(prisma, { balance: 50000 });
    const tokenB = mintToken({ sub: ownerB.id, email: ownerB.email });

    // A's earlier withdrawal owns the key. Replicate the server's namespacing
    // (WD_ + sha256(clientKey).slice(0,32).toUpperCase()).
    const namespaced = `WD_${crypto
      .createHash('sha256')
      .update('shared-client-key')
      .digest('hex')
      .slice(0, 32)
      .toUpperCase()}`;
    await prisma.transaction.create({
      data: {
        senderId: ownerA.id,
        receiverId: ownerA.id,
        amount: 10000,
        type: 'withdrawal',
        status: 'success',
        reference: 'TRF_A_OWNER_1',
        paymentReference: namespaced,
      },
    });

    mockHappyPaystack();

    const res = await request(app.getHttpServer())
      .post(WITHDRAW)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ ...withdrawalDto(10000), idempotencyKey: 'shared-client-key' });

    // The foreign withdrawal is never returned; the caller is not debited and
    // no transfer is minted under someone else's key.
    expect(res.status).toBe(409);
    const bAfter = await prisma.user.findUnique({ where: { id: ownerB.id } });
    expect(bAfter!.balance).toBeCloseTo(50000, 5);

    const bRows = await prisma.transaction.count({ where: { senderId: ownerB.id } });
    expect(bRows).toBe(0);
  });
});

