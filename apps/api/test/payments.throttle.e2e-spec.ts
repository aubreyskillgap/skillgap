import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as crypto from 'crypto';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { describeDb } from './helpers/describe-db';

// One describe, therefore one createTestApp(). Every additional app instance
// opens another BullMQ/Redis connection that is only released in afterAll, and
// the pre-existing "Unhandled error. (Connection is closed.)" teardown artifact
// in this suite gets markedly flakier as the app count rises.
describeDb('Payments route hardening (WR-12, WR-13)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ownerId: string;
  let token: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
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
    const owner = await seedUser(prisma, { balance: 0 });
    ownerId = owner.id;
    token = mintToken({ sub: owner.id, email: owner.email });
  });

  it('GET /payments/verify/:reference is rate limited even though it credits a balance', async () => {
    // The route is a GET that mutates money, so the global 100 req/60s is the
    // only thing that used to stand between a link prefetcher and a settled
    // deposit. It now carries a route limit of 20.
    const LIMIT = 20;
    const statuses: number[] = [];
    for (let i = 0; i < LIMIT + 5; i += 1) {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/payments/verify/DEP-NONEXISTENT-${i}`)
        .set('Authorization', `Bearer ${token}`);
      statuses.push(res.status);
    }

    // The reference does not exist, so the honest answer is 404 -- never a 429
    // before the limit, and a 429 once it is reached.
    expect(statuses.slice(0, LIMIT).every((s) => s === 404)).toBe(true);
    expect(statuses.slice(LIMIT)).toContain(429);
    expect(statuses).not.toContain(201);
    expect(ownerId).toBeDefined();
  });

  it('the webhook is exempt from throttling', async () => {
    // Paystack fans out several events per transfer and retries for up to 72h.
    // The global limit is 100 req/60s; a legitimate burst must not be 429'd,
    // because the handler acknowledges { received: true } and a throttled
    // settlement would be dropped invisibly.
    const secret = 'throttle-probe-secret';
    await prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: { paystackSecretKey: secret },
      create: { id: 'default', paystackSecretKey: secret },
    });
    const svc = app.get(SystemSettingsService) as unknown as {
      cachedSettings: unknown;
      cacheExpiresAt: number;
      getSettings: () => Promise<unknown>;
    };
    svc.cachedSettings = null;
    svc.cacheExpiresAt = 0;
    await svc.getSettings();

    const rawBody = JSON.stringify({
      event: 'transfer.success',
      data: { transfer_code: 'TRF-THROTTLE', status: 'success' },
    });
    const signature = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');

    const statuses: number[] = [];
    for (let i = 0; i < 105; i += 1) {
      const res = await request(app.getHttpServer())
        .post('/api/v1/payments/webhook')
        .set('x-paystack-signature', signature)
        .set('Content-Type', 'application/json')
        .send(rawBody);
      statuses.push(res.status);
    }

    // No request may be throttled. The row does not exist, so each is a
    // well-formed acknowledgement of an unknown transfer.
    expect(statuses).not.toContain(429);
    expect(statuses.every((s) => s === 201)).toBe(true);
  });

  it('WR-13: GET /payments/success no longer serves a canned success claim', async () => {
    // It used to render "Deposit Successful" plus an attacker-supplied amount
    // with no gateway call and no auth check -- a ready-made phishing page on
    // the platform's own domain, and a canned success claim a user would
    // believe over an actually failed deposit. Nothing referenced it: the
    // Paystack callbackUrl resolves to settings.paystackCallbackUrl,
    // PAYSTACK_CALLBACK_URL, or https://skillgap.co/payment-callback.
    const res = await request(app.getHttpServer())
      .get('/api/v1/payments/success')
      .query({ amount: '5000000' });

    expect(res.status).toBe(404);
    expect(res.text).not.toContain('Deposit Successful');
  });
});
