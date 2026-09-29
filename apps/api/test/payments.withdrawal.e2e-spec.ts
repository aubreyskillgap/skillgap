import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { CommissionType } from '@skillgap/prisma';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, mockPaystackFetch, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';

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
describe('withdrawal limits', () => {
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
