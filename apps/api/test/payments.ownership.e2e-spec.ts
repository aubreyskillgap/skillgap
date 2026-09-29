import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, mockPaystackFetch, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { describeDb } from './helpers/describe-db';

const FINALIZE = '/api/v1/payments/finalize-withdrawal';
const RECIPIENT = '/api/v1/payments/recipient';
const WITHDRAW_VERIFY = (reference: string) => `/api/v1/payments/withdraw/verify/${reference}`;

/**
 * FIX-06 ownership scoping (D-11/D-12/D-13). Boots the real AppModule against
 * DATABASE_URL_TEST so the full guard chain (JwtAuthGuard -> RolesGuard ->
 * PermissionsGuard -> ThrottlerGuard) is exercised, with Paystack fetch mocked.
 */
describeDb('Payments ownership & permission scoping (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    // Deterministic settings row + warm the in-memory cache (the withdraw/list
    // paths read settings before any gateway call).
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

  it('ownership 404: a foreign caller cannot verify or finalize another user withdrawal', async () => {
    const ownerA = await seedUser(prisma, { balance: 5000 });
    const ownerB = await seedUser(prisma, { balance: 0 });
    const tokenA = mintToken({ sub: ownerA.id, email: ownerA.email });
    const tokenB = mintToken({ sub: ownerB.id, email: ownerB.email });
    const reference = 'TRF-OWNER-1';

    // A pending withdrawal owned by A (balance was debited at initiation).
    await prisma.transaction.create({
      data: {
        senderId: ownerA.id,
        receiverId: ownerA.id,
        amount: 1000,
        fee: 20,
        netAmount: 980,
        type: 'withdrawal',
        status: 'pending',
        reference,
        paymentReference: reference,
      },
    });

    // A generic mock proves the 404 is raised BEFORE any Paystack call.
    const fetchMock = mockPaystackFetch(() => ({
      status: 404,
      body: { status: false, message: 'Not found' },
    }));

    const foreignVerify = await request(app.getHttpServer())
      .get(WITHDRAW_VERIFY(reference))
      .set('Authorization', `Bearer ${tokenB}`);
    expect(foreignVerify.status).toBe(404);

    const foreignFinalize = await request(app.getHttpServer())
      .post(FINALIZE)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ transfer_code: reference, otp: '123456' });
    expect(foreignFinalize.status).toBe(404);

    // An unknown reference is indistinguishable from a foreign one (D-11: no enumeration).
    const unknown = await request(app.getHttpServer())
      .get(WITHDRAW_VERIFY('TRF-DOES-NOT-EXIST'))
      .set('Authorization', `Bearer ${tokenA}`);
    expect(unknown.status).toBe(404);
    expect(foreignVerify.body.message).toBe(unknown.body.message);

    // No money moved and no gateway call escaped for the foreign caller.
    const a = await prisma.user.findUnique({ where: { id: ownerA.id } });
    expect(a!.balance).toBeCloseTo(5000, 5);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('recipient scope: a caller sees only their own recipients; manage payments sees all', async () => {
    const owner = await seedUser(prisma, { balance: 0 });
    const token = mintToken({ sub: owner.id, email: owner.email });
    const manager = await seedUser(prisma, { balance: 0 });
    const managerToken = mintToken({
      sub: manager.id,
      email: manager.email,
      permissions: ['manage payments'],
    });

    // The caller owns exactly one of the two Paystack recipients.
    await prisma.bankAccount.create({
      data: {
        userId: owner.id,
        accountNumber: '0123456789',
        accountName: 'Owner Account',
        bankCode: '058',
        bankName: 'Test Bank',
        recipientCode: 'RCP_MINE',
      },
    });

    mockPaystackFetch((url) => {
      if (url === 'https://api.paystack.co/transferrecipient') {
        return {
          body: {
            status: true,
            data: [
              { recipient_code: 'RCP_MINE', name: 'Mine' },
              { recipient_code: 'RCP_OTHER', name: 'Other' },
            ],
          },
        };
      }
      return { status: 404, body: { status: false, message: 'Not found' } };
    });

    const mine = await request(app.getHttpServer())
      .get(RECIPIENT)
      .set('Authorization', `Bearer ${token}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data.data).toHaveLength(1);
    expect(mine.body.data.data[0].recipient_code).toBe('RCP_MINE');

    const all = await request(app.getHttpServer())
      .get(RECIPIENT)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(all.status).toBe(200);
    expect(all.body.data.data).toHaveLength(2);
  });

  it('manage payments: creating a gateway recipient requires the permission', async () => {
    const owner = await seedUser(prisma, { balance: 0 });
    const token = mintToken({ sub: owner.id, email: owner.email });
    const manager = await seedUser(prisma, { balance: 0 });
    const managerToken = mintToken({
      sub: manager.id,
      email: manager.email,
      permissions: ['manage payments'],
    });

    const body = { name: 'New Recipient', account_number: '0123456789', bank_code: '058' };

    // Without the permission the account-level gateway operation is refused.
    const denied = await request(app.getHttpServer())
      .post(RECIPIENT)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
    expect(denied.status).toBe(403);

    mockPaystackFetch((url) => {
      if (url === 'https://api.paystack.co/transferrecipient') {
        return { body: { status: true, data: { recipient_code: 'RCP_NEW' } } };
      }
      return { status: 404, body: { status: false, message: 'Not found' } };
    });

    const allowed = await request(app.getHttpServer())
      .post(RECIPIENT)
      .set('Authorization', `Bearer ${managerToken}`)
      .send(body);
    expect(allowed.status).toBe(201);
    expect(allowed.body.data.data.recipient_code).toBe('RCP_NEW');
  });
});
