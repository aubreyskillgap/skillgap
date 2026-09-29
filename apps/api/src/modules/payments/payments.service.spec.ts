import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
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
      },
    };

    const prisma = {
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
    expect(created.paymentReference).toBe('TRF_TEST_1');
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
});
