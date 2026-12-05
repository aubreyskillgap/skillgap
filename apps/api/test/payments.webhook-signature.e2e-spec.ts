import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import * as crypto from 'crypto';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { describeDb } from './helpers/describe-db';

const WEBHOOK = '/api/v1/payments/webhook';

const sign = (secret: string, rawBody: string) =>
  crypto.createHmac('sha512', secret).update(rawBody).digest('hex');

describeDb('Paystack webhook signature verification (WR-08)', () => {
  const SECRET = 'test-paystack-secret-wr08';

  let app: INestApplication;
  let prisma: PrismaService;

  const setSecret = async (paystackSecretKey: string | null) => {
    await prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: { paystackSecretKey },
      create: { id: 'default', paystackSecretKey },
    });
    // SystemSettingsService.getSettings() short-circuits on a still-valid cache,
    // so a bare getSettings() here would keep serving the previous test's secret
    // and the "unconfigured" case would silently still be configured.
    const svc = app.get(SystemSettingsService) as unknown as {
      cachedSettings: unknown;
      cacheExpiresAt: number;
      getSettings: () => Promise<unknown>;
    };
    svc.cachedSettings = null;
    svc.cacheExpiresAt = 0;
    await svc.getSettings();
  };

  const post = (payload: unknown, signature: string | undefined) => {
    const rawBody = JSON.stringify(payload);
    const req = request(app.getHttpServer())
      .post(WEBHOOK)
      .set('Content-Type', 'application/json');
    if (signature !== undefined) req.set('x-paystack-signature', signature);
    return req.send(rawBody);
  };

  const payload = (reference: string) => ({
    event: 'transfer.success',
    data: { transfer_code: reference, status: 'success' },
  });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  it('accepts a validly signed delivery and processes it', async () => {
    await setSecret(SECRET);
    const owner = await seedUser(prisma, { balance: 0 });
    const reference = 'TRF-WR08-OK';
    await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: 1000,
        fee: 20,
        netAmount: 980,
        type: 'withdrawal',
        status: 'pending',
        reference,
      },
    });

    const res = await post(payload(reference), sign(SECRET, JSON.stringify(payload(reference))));
    expect(res.status).toBe(201);
    expect(res.body.data.received).toBe(true);

    const txn = await prisma.transaction.findFirst({ where: { reference, type: 'withdrawal' } });
    expect(txn!.status).toBe('success');
  });

  it('rejects a wrong signature with 401 and leaves the row untouched', async () => {
    await setSecret(SECRET);
    const owner = await seedUser(prisma, { balance: 0 });
    const reference = 'TRF-WR08-BAD';
    await prisma.transaction.create({
      data: {
        senderId: owner.id,
        receiverId: owner.id,
        amount: 1000,
        fee: 20,
        netAmount: 980,
        type: 'withdrawal',
        status: 'pending',
        reference,
      },
    });

    const res = await post(payload(reference), sign('the-wrong-secret', JSON.stringify(payload(reference))));
    expect(res.status).toBe(401);

    const txn = await prisma.transaction.findFirst({ where: { reference, type: 'withdrawal' } });
    expect(txn!.status).toBe('pending');
  });

  it('rejects a forged empty-string-secret signature when unconfigured', async () => {
    // WR-08: the old `|| ''` fallback meant createHmac('sha512', '') was a
    // perfectly valid key, so anyone guessing the deployment was unconfigured
    // could forge the signature. With no secret the route must refuse outright.
    //
    // CR-02: `setSecret(null)` only empties the DB setting -- the controller
    // then falls back to `PAYSTACK_SECRET_KEY` from the environment, which
    // setup-e2e.ts loads from apps/api/.env. The old test therefore reached the
    // signature-mismatch branch (401) on any machine with a Paystack key
    // configured -- i.e. it passed only where the unconfigured case cannot
    // happen. Isolate the env var for this case so the "no secret" branch is
    // genuinely exercised.
    const config = app.get(ConfigService);
    const realGet = config.get.bind(config);
    const spy = jest
      .spyOn(config, 'get')
      .mockImplementation((key: string) =>
        key === 'PAYSTACK_SECRET_KEY' ? undefined : (realGet(key) as never),
      );

    try {
      await setSecret(null);
      const owner = await seedUser(prisma, { balance: 0 });
      const reference = 'TRF-WR08-NOSECRET';
      await prisma.transaction.create({
        data: {
          senderId: owner.id,
          receiverId: owner.id,
          amount: 1000,
          fee: 20,
          netAmount: 980,
          type: 'withdrawal',
          status: 'pending',
          reference,
        },
      });

      const res = await post(payload(reference), sign('', JSON.stringify(payload(reference))));
      expect(res.status).toBe(500); // misconfiguration, not a signature verdict

      const txn = await prisma.transaction.findFirst({ where: { reference, type: 'withdrawal' } });
      expect(txn!.status).toBe('pending');
    } finally {
      spy.mockRestore();
    }
  });

  it('rejects missing, empty, malformed, and truncated signatures with 401', async () => {
    await setSecret(SECRET);
    const body = JSON.stringify(payload('TRF-WR08-MALFORMED'));

    // Missing header entirely.
    expect((await post(payload('TRF-WR08-MALFORMED'), undefined)).status).toBe(401);
    // Empty header.
    expect((await post(payload('TRF-WR08-MALFORMED'), '')).status).toBe(401);
    // Valid length, not hex -- Buffer.from(x, 'hex') silently stops at the first
    // invalid pair, so the length guard must not be skipped.
    expect((await post(payload('TRF-WR08-MALFORMED'), 'z'.repeat(128))).status).toBe(401);
    // Truncated: right prefix, wrong length. timingSafeEqual THROWS on a length
    // mismatch, which would surface as a 500, so the length check must come first.
    expect((await post(payload('TRF-WR08-MALFORMED'), sign(SECRET, body).slice(0, 20))).status).toBe(401);
  });
});
