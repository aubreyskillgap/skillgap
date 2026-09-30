import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentsService } from './payments.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MailService } from '../mail/mail.service';
import { SystemSettingsService } from '../system-settings/system-settings.service';

/**
 * Pure fee-math unit coverage for `initiateWithdrawal` (FIX-01; D-01..D-03/D-17/D-18).
 *
 * No DB and no network: PrismaService, the settings service, and `global.fetch`
 * (Paystack) are all mocked. This pins the deduct-from-amount semantics, 2dp
 * rounding, integer-kobo transfer, and both D-03 guards, plus the C1-02
 * fee-rate boundary (the effective minimum gross depends on the fee rate).
 */

const MIN_WITHDRAWAL = 1000;

interface SettingsShape {
  minWithdrawal: number;
  maxWithdrawal: number;
  withdrawCommission: number;
  withdrawCommissionType: string;
  paystackSecretKey: string;
  paystackCallbackUrl: string;
}

function baseSettings(overrides: Partial<SettingsShape> = {}): SettingsShape {
  return {
    minWithdrawal: MIN_WITHDRAWAL,
    maxWithdrawal: 500000,
    withdrawCommission: 0,
    withdrawCommissionType: 'percentage',
    paystackSecretKey: 'sk_test',
    paystackCallbackUrl: 'https://example.test/callback',
    ...overrides,
  };
}

describe('PaymentsService withdrawal fee math', () => {
  let service: PaymentsService;
  let currentSettings: SettingsShape;
  let tx: any;
  let prisma: any;

  const baseDto = { amount: 10000, bankCode: '058', accountNumber: '0123456789' };

  beforeEach(async () => {
    currentSettings = baseSettings();

    tx = {
      bankAccount: { create: jest.fn() },
      // CR-04: the balance debit is a conditional `updateMany` (atomic
      // `balance: { gte: gross }` guard), not an unguarded `update`.
      user: { update: jest.fn(), updateMany: jest.fn(async () => ({ count: 1 })) },
      transaction: {
        create: jest.fn(async ({ data }: any) => ({ id: 'txn-1', ...data })),
        // CR-02: the compensating refund claims the row with the same guarded
        // `pending -> failed` UPDATE the webhook refund uses.
        updateMany: jest.fn(async () => ({ count: 1 })),
      },
    };

    prisma = {
      user: {
        findUnique: jest.fn(async () => ({
          id: 'u1',
          email: 'u1@example.com',
          balance: 1_000_000,
        })),
      },
      bankAccount: {
        findFirst: jest.fn(async () => ({ recipientCode: 'RCP_1', accountName: 'Test User' })),
      },
      // CR-02: binding the durable row to the gateway transfer_code happens after
      // the transfer, outside any transaction. WR-03: the idempotency replay is
      // now an owner-scoped findFirst plus a global findUnique foreign-key probe.
      transaction: {
        update: jest.fn(async () => ({ id: 'txn-1' })),
        findFirst: jest.fn(async () => null),
        findUnique: jest.fn(async () => null),
      },
      $transaction: jest.fn(async (cb: any) => cb(tx)),
    };

    const systemSettings = {
      getSettings: jest.fn(async () => currentSettings),
      calculateCommission: jest.fn(
        (amount: number, rate: number, type: string) =>
          type === 'percentage' ? amount * (rate / 100) : rate,
      ),
    };

    // Canned Paystack responses — no network.
    (global as any).fetch = jest.fn(async (url: any) => ({
      ok: true,
      status: 200,
      json: async () =>
        String(url).includes('/balance')
          ? { status: true, data: [{ currency: 'NGN', balance: 1_000_000_00 }] }
          : { status: true, data: { transfer_code: 'TRF_TEST_1', status: 'pending' } },
    }));

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: ConfigService, useValue: { get: jest.fn() } },
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: { create: jest.fn() } },
        { provide: MailService, useValue: { queueMail: jest.fn() } },
        { provide: SystemSettingsService, useValue: systemSettings },
      ],
    }).compile();

    service = moduleRef.get(PaymentsService);
  });

  it('gross 10000 at a 2% percentage fee -> fee 200.00, net 9800.00', async () => {
    currentSettings = baseSettings({ withdrawCommission: 2, withdrawCommissionType: 'percentage' });

    const result = await service.initiateWithdrawal('u1', { ...baseDto });

    expect(result.amount).toBe(10000);
    expect(result.fee).toBe(200);
    expect(result.netAmount).toBe(9800);
    expect(typeof result.fee).toBe('number');
    expect(typeof result.netAmount).toBe('number');
  });

  it('gross 10000 at a fixed 50 fee -> fee 50.00, net 9950.00', async () => {
    currentSettings = baseSettings({ withdrawCommission: 50, withdrawCommissionType: 'fixed' });

    const result = await service.initiateWithdrawal('u1', { ...baseDto });

    expect(result.fee).toBe(50);
    expect(result.netAmount).toBe(9950);
  });

  it('rounds the fee to 2dp half-up: gross 3333 at 3% -> fee 99.99, net 3233.01', async () => {
    currentSettings = baseSettings({ withdrawCommission: 3, withdrawCommissionType: 'percentage' });

    const result = await service.initiateWithdrawal('u1', { ...baseDto, amount: 3333 });

    expect(result.fee).toBe(99.99);
    expect(result.netAmount).toBe(3233.01);
  });

  it('WR-06: rounds a half-way fee UP, where the old float path rounded it down', async () => {
    // 2001 * 7.5% = 150.075 exactly. In binary float the product is
    // 150.07499999999999, so `Math.round(x * 100) / 100` produced 150.07 —
    // a kobo UNDER-charge on every such withdrawal. Decimal + ROUND_HALF_UP
    // gives 150.08.
    currentSettings = baseSettings({ withdrawCommission: 7.5, withdrawCommissionType: 'percentage' });

    const result = await service.initiateWithdrawal('u1', { ...baseDto, amount: 2001 });

    expect(result.fee).toBe(150.08);
    expect(result.netAmount).toBe(1850.92);

    // The float path would have produced these — pinned so the regression
    // cannot come back.
    expect(Math.round(2001 * (7.5 / 100) * 100) / 100).toBe(150.07);
  });

  it('WR-06: sends exact integer kobo derived from the Decimal net', async () => {
    // net 1850.92. `Math.round(1850.92 * 100)` in binary float yields 185092
    // (one kobo short of the Decimal answer) because the float fee was a kobo
    // too low; the Decimal path yields exactly 185092 from net 1850.92 -> 185092.
    currentSettings = baseSettings({ withdrawCommission: 7.5, withdrawCommissionType: 'percentage' });

    const result = await service.initiateWithdrawal('u1', { ...baseDto, amount: 2001 });

    const fetchMock = (global as any).fetch as jest.Mock;
    const transferCall = fetchMock.mock.calls.find(
      ([url]: [any]) => String(url) === 'https://api.paystack.co/transfer',
    );
    const body = JSON.parse((transferCall as any)[1].body);
    expect(Number.isInteger(body.amount)).toBe(true);
    // 2001 gross - 150.08 fee = 1850.92 net -> 185092 kobo.
    expect(body.amount).toBe(185092);
    expect(result.netAmount).toBe(1850.92);
  });

  it('rejects a withdrawal whose computed fee is >= the requested amount (400)', async () => {
    currentSettings = baseSettings({ withdrawCommission: 10000, withdrawCommissionType: 'fixed' });

    await expect(
      service.initiateWithdrawal('u1', { ...baseDto, amount: 10000 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a withdrawal whose computed net is below minWithdrawal (400)', async () => {
    // C1-02 boundary at the locked D-02a 2% rate: gross 1000 -> fee 20 -> net 980 < 1000.
    currentSettings = baseSettings({ withdrawCommission: 2, withdrawCommissionType: 'percentage' });

    await expect(
      service.initiateWithdrawal('u1', { ...baseDto, amount: 1000 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a withdrawal below the minimum gross (400)', async () => {
    await expect(
      service.initiateWithdrawal('u1', { ...baseDto, amount: 500 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a withdrawal above the maximum gross (400)', async () => {
    await expect(
      service.initiateWithdrawal('u1', { ...baseDto, amount: 600000 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('C1-02 boundary: at a 0% fee a gross of exactly minWithdrawal succeeds', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    const result = await service.initiateWithdrawal('u1', { ...baseDto, amount: 1000 });

    expect(result.fee).toBe(0);
    expect(result.netAmount).toBe(1000);
  });

  it('C1-02 effective minimum: at 2% a gross of 1021 succeeds with net 1000.58', async () => {
    currentSettings = baseSettings({ withdrawCommission: 2, withdrawCommissionType: 'percentage' });

    const result = await service.initiateWithdrawal('u1', { ...baseDto, amount: 1021 });

    expect(result.fee).toBe(20.42);
    expect(result.netAmount).toBe(1000.58);
  });

  it('transfers the net as integer kobo (never dto.amount * 100)', async () => {
    currentSettings = baseSettings({ withdrawCommission: 2, withdrawCommissionType: 'percentage' });

    const result = await service.initiateWithdrawal('u1', { ...baseDto, amount: 1021 });

    expect(result.netAmount).toBe(1000.58);

    const fetchMock = (global as any).fetch as jest.Mock;
    const transferCall = fetchMock.mock.calls.find(
      ([url]: [any]) => String(url) === 'https://api.paystack.co/transfer',
    );
    expect(transferCall).toBeDefined();
    const body = JSON.parse((transferCall as any)[1].body);
    expect(body.amount).toBe(100058); // round(1000.58 * 100)
  });

  it('persists the gross, fee, and net on the created transaction', async () => {
    currentSettings = baseSettings({ withdrawCommission: 2, withdrawCommissionType: 'percentage' });

    await service.initiateWithdrawal('u1', { ...baseDto, amount: 10000 });

    expect(tx.transaction.create).toHaveBeenCalledTimes(1);
    const created = tx.transaction.create.mock.calls[0][0].data;
    expect(created.amount).toBe(10000);
    expect(created.fee).toBe(200);
    expect(created.netAmount).toBe(9800);
    // CR-02: the durable idempotency key is minted BEFORE the gateway call, so
    // `paymentReference` is never the post-hoc `transfer_code`.
    expect(created.paymentReference).toMatch(/^WD_[0-9A-F]{24}$/);
    expect(created.reference).toBeNull();
  });

  it('CR-02: writes the ledger row and the debit BEFORE calling Paystack', async () => {
    currentSettings = baseSettings({ withdrawCommission: 2, withdrawCommissionType: 'percentage' });

    const fetchMock = (global as any).fetch as jest.Mock;
    const createOrder: string[] = [];
    tx.transaction.create.mockImplementation(async ({ data }: any) => {
      createOrder.push('create');
      return { id: 'txn-1', ...data };
    });
    tx.user.updateMany.mockImplementation(async () => {
      createOrder.push('debit');
      return { count: 1 };
    });
    fetchMock.mockImplementation(async (url: any) => {
      createOrder.push(String(url).includes('/transfer') ? 'transfer' : 'other');
      return {
        ok: true,
        status: 200,
        json: async () => ({ status: true, data: { transfer_code: 'TRF_TEST_1', status: 'pending' } }),
      };
    });

    const result = await service.initiateWithdrawal('u1', { ...baseDto, amount: 10000 });

    expect(createOrder.indexOf('transfer')).toBeGreaterThan(createOrder.indexOf('debit'));
    expect(createOrder.indexOf('create')).toBeLessThan(createOrder.indexOf('transfer'));
    // The row is bound to the gateway transfer_code once Paystack answers.
    expect(result.transferCode).toBe('TRF_TEST_1');
  });

  it('CR-02: a failed gateway call compensates the debit instead of stranding it', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    (global as any).fetch = jest.fn(async () => ({
      ok: false,
      status: 400,
      json: async () => ({ status: false, message: 'Insufficient balance on gateway' }),
    }));

    await expect(
      service.initiateWithdrawal('u1', { ...baseDto, amount: 1000 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    // The durable row was claimed as `failed` and the gross credited back.
    expect(tx.transaction.updateMany).toHaveBeenCalledWith({
      where: { id: 'txn-1', status: 'pending' },
      data: { status: 'failed' },
    });
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { balance: { increment: 1000 } },
    });
  });

  it('WR-09: a 200 with no transfer_code is rejected instead of binding undefined', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    (global as any).fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ status: true, data: {} }),
    }));

    await expect(
      service.initiateWithdrawal('u1', { ...baseDto, amount: 1000 }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);

    // No bind write with `reference: undefined`, and no refund (the outcome is
    // indeterminate -- the transfer may be live).
    expect(prisma.transaction.update).not.toHaveBeenCalled();
    expect(tx.transaction.updateMany).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('WR-02: an indeterminate transport failure does NOT refund the debit', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    // fetch rejects before any response -- the request may already be queued at
    // Paystack, so the outcome is unknown and the debit must stay put.
    (global as any).fetch = jest.fn(async () => {
      throw new TypeError('fetch failed');
    });

    await expect(
      service.initiateWithdrawal('u1', { ...baseDto, amount: 1000 }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);

    // No refund and no balance credit: the row stays pending for reconciliation.
    expect(tx.transaction.updateMany).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('WR-02: a JSON 5xx from Paystack is indeterminate and does NOT refund the debit', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    // A JSON-bodied 5xx: Paystack may have accepted/queued the transfer before
    // its own internal error, so the outcome is indeterminate. Refunding here
    // would let a later `transfer.success` become an unbacked credit.
    (global as any).fetch = jest.fn(async () => ({
      ok: false,
      status: 502,
      json: async () => ({ status: false, message: 'Bad gateway' }),
    }));

    await expect(
      service.initiateWithdrawal('u1', { ...baseDto, amount: 1000 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(tx.transaction.updateMany).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('WR-03: the Paystack transfer carries the durable idempotency key as its reference', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    await service.initiateWithdrawal('u1', { ...baseDto, amount: 1000, idempotencyKey: 'stable-key' });

    const created = tx.transaction.create.mock.calls[0][0].data;
    const fetchMock = (global as any).fetch as jest.Mock;
    const transferCall = fetchMock.mock.calls.find(
      ([url]: [any]) => String(url) === 'https://api.paystack.co/transfer',
    );
    expect(transferCall).toBeDefined();
    const body = JSON.parse((transferCall as any)[1].body);
    // The stable reference is what a later webhook/verify can resolve on even when
    // no transfer_code was captured.
    expect(body.reference).toBe(created.paymentReference);
  });

  it('WR-03: reconcileStrandedWithdrawals refunds a stranded row when Paystack has no transfer (404)', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    prisma.transaction.findMany = jest.fn(async () => [
      { id: 'txn-stranded', senderId: 'u1', amount: 1000, paymentReference: 'WD_STRANDED' },
    ]);
    (global as any).fetch = jest.fn(async () => ({
      ok: false,
      status: 404,
      json: async () => ({ status: false, message: 'Transfer not found' }),
    }));

    const resolved = await service.reconcileStrandedWithdrawals(0);

    expect(resolved).toBe(1);
    // Guarded refund: claimed the pending row and credited the gross back.
    expect(tx.transaction.updateMany).toHaveBeenCalledWith({
      where: { id: 'txn-stranded', status: 'pending' },
      data: { status: 'failed' },
    });
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { balance: { increment: 1000 } },
    });
  });

  it('WR-03: reconcileStrandedWithdrawals marks a confirmed success without moving money', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    prisma.transaction.findMany = jest.fn(async () => [
      { id: 'txn-live', senderId: 'u1', amount: 1000, paymentReference: 'WD_LIVE' },
    ]);
    prisma.transaction.updateMany = jest.fn(async () => ({ count: 1 }));
    (global as any).fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ status: true, data: { status: 'success', transfer_code: 'TRF_LIVE' } }),
    }));

    const resolved = await service.reconcileStrandedWithdrawals(0);

    expect(resolved).toBe(1);
    expect(prisma.transaction.updateMany).toHaveBeenCalledWith({
      where: { id: 'txn-live', status: 'pending' },
      data: { status: 'success' },
    });
    expect(tx.user.update).not.toHaveBeenCalled(); // success moves no money
  });

  it('CR-01: a failed transfer_code bind does NOT refund the live transfer', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    // The bind write fails once; the recovery re-write succeeds.
    const bindError = new Error('bind failed');
    prisma.transaction.update = jest
      .fn()
      .mockRejectedValueOnce(bindError)
      .mockResolvedValueOnce({ id: 'txn-1' });

    await expect(
      service.initiateWithdrawal('u1', { ...baseDto, amount: 1000 }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);

    // Paystack already moved the money: the gross must NOT be credited back.
    expect(tx.transaction.updateMany).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();

    // The recovery write persists the transfer_code so the webhook can still
    // resolve the row, and leaves it claimable (status pending).
    expect(prisma.transaction.update).toHaveBeenCalledTimes(2);
    expect(prisma.transaction.update.mock.calls[1][0]).toEqual({
      where: { id: 'txn-1' },
      data: { reference: 'TRF_TEST_1', status: 'pending' },
    });
  });

  it('CR-04: debits via a conditional updateMany guarded on balance >= gross', async () => {
    currentSettings = baseSettings({ withdrawCommission: 2, withdrawCommissionType: 'percentage' });

    await service.initiateWithdrawal('u1', { ...baseDto, amount: 10000 });

    expect(tx.user.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'u1', balance: { gte: 10000 } },
      data: { balance: { decrement: 10000 } },
    });
    // The unguarded read-then-set form must never be used for a money movement.
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('CR-04: rejects the withdrawal when the atomic balance guard loses the race (400)', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });
    // The pre-flight read still passes, but the guarded UPDATE matches 0 rows
    // (another request drained the balance in between) -> no overspend.
    tx.user.updateMany = jest.fn(async () => ({ count: 0 }));

    await expect(
      service.initiateWithdrawal('u1', { ...baseDto, amount: 1000 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(tx.transaction.create).not.toHaveBeenCalled();
  });

  it('WR-05: a replayed idempotency key returns the original withdrawal and never calls Paystack', async () => {
    currentSettings = baseSettings({ withdrawCommission: 2, withdrawCommissionType: 'percentage' });

    prisma.transaction.findFirst = jest.fn(async () => ({
      id: 'txn-existing',
      reference: 'TRF_EXISTING_1',
      amount: 10000,
      fee: 200,
      netAmount: 9800,
    }));

    const result = await service.initiateWithdrawal('u1', { ...baseDto, idempotencyKey: 'client-key-1' });

    expect(result).toEqual({
      status: 'success',
      message: 'Withdrawal initiated',
      transactionId: 'txn-existing',
      transferCode: 'TRF_EXISTING_1',
      amount: 10000,
      fee: 200,
      netAmount: 9800,
    });
    // No second debit, no second transfer.
    expect(tx.transaction.create).not.toHaveBeenCalled();
    expect(tx.user.updateMany).not.toHaveBeenCalled();
    expect((global as any).fetch).not.toHaveBeenCalled();
  });

  it('WR-05: the same client key maps to the same stored paymentReference across requests', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    await service.initiateWithdrawal('u1', { ...baseDto, amount: 1000, idempotencyKey: 'stable-key' });
    const first = tx.transaction.create.mock.calls[0][0].data.paymentReference;

    prisma.transaction.findUnique = jest.fn(async () => null);
    tx.transaction.create = jest.fn(async ({ data }: any) => ({ id: 'txn-2', ...data }));
    await service.initiateWithdrawal('u1', { ...baseDto, amount: 1000, idempotencyKey: 'stable-key' });
    const second = tx.transaction.create.mock.calls[0][0].data.paymentReference;

    expect(first).toBe(second);
    expect(first).toMatch(/^WD_[0-9A-F]{32}$/);
  });

  it('WR-05: a P2002 race on the unique key resolves to the winning row instead of erroring', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    const p2002: any = new Error('Unique constraint failed');
    p2002.code = 'P2002';
    prisma.$transaction = jest.fn(async () => { throw p2002; });
    prisma.transaction.findFirst = jest.fn(async () => ({
      id: 'txn-winner',
      reference: 'TRF_WINNER_1',
      amount: 1000,
      fee: 0,
      netAmount: 1000,
    }));

    const result = await service.initiateWithdrawal('u1', { ...baseDto, amount: 1000, idempotencyKey: 'race-key' });

    expect(result.transactionId).toBe('txn-winner');
    expect(result.transferCode).toBe('TRF_WINNER_1');
    expect((global as any).fetch).not.toHaveBeenCalled();
  });

  it('WR-04: a terminal (failed) row is surfaced as a conflict, never a fabricated success', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    // The status-filtered replay lookup misses (the row is `failed`), but the
    // global probe sees this caller's terminal row.
    prisma.transaction.findFirst = jest.fn(async () => null);
    prisma.transaction.findUnique = jest.fn(async () => ({ id: 'txn-failed', senderId: 'u1' }));

    await expect(
      service.initiateWithdrawal('u1', { ...baseDto, amount: 1000, idempotencyKey: 'failed-key' }),
    ).rejects.toBeInstanceOf(ConflictException);

    // No success response, no second debit, no second transfer.
    expect(tx.transaction.create).not.toHaveBeenCalled();
    expect(tx.user.updateMany).not.toHaveBeenCalled();
    expect((global as any).fetch).not.toHaveBeenCalled();
  });

  it('WR-04: a pending row still replays as an in-flight success', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    prisma.transaction.findFirst = jest.fn(async () => ({
      id: 'txn-pending',
      reference: null,
      amount: 1000,
      fee: 0,
      netAmount: 1000,
      status: 'pending',
    }));

    const result = await service.initiateWithdrawal('u1', {
      ...baseDto,
      amount: 1000,
      idempotencyKey: 'pending-key',
    });

    expect(result.transactionId).toBe('txn-pending');
    expect(result.status).toBe('success');
    expect(tx.transaction.create).not.toHaveBeenCalled();
    expect((global as any).fetch).not.toHaveBeenCalled();
  });

  it('WR-03: a client key already owned by another account is rejected with 409', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    // No replay for THIS caller, but the key exists in the global namespace,
    // owned by someone else. Returning it would leak another account's
    // withdrawal; silently proceeding would double-spend the key.
    prisma.transaction.findFirst = jest.fn(async () => null);
    prisma.transaction.findUnique = jest.fn(async () => ({ id: 'txn-foreign' }));

    await expect(
      service.initiateWithdrawal('u1', { ...baseDto, amount: 1000, idempotencyKey: 'shared-key' }),
    ).rejects.toBeInstanceOf(ConflictException);

    // The foreign row is never returned and nothing is debited.
    expect(tx.transaction.create).not.toHaveBeenCalled();
    expect(tx.user.updateMany).not.toHaveBeenCalled();
    expect((global as any).fetch).not.toHaveBeenCalled();
  });

  it('WR-05: omitting the key still works (older clients) and mints a unique key each time', async () => {
    currentSettings = baseSettings({ withdrawCommission: 0, withdrawCommissionType: 'percentage' });

    await service.initiateWithdrawal('u1', { ...baseDto, amount: 1000 });
    const first = tx.transaction.create.mock.calls[0][0].data.paymentReference;

    await service.initiateWithdrawal('u1', { ...baseDto, amount: 1000 });
    const second = tx.transaction.create.mock.calls[1][0].data.paymentReference;

    expect(first).toMatch(/^WD_[0-9A-F]{24}$/);
    expect(second).toMatch(/^WD_[0-9A-F]{24}$/);
    expect(first).not.toBe(second);
  });
});
