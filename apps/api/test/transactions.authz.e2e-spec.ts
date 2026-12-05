import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { describeDb } from './helpers/describe-db';

const TX = '/api/v1/transactions';

/**
 * CR-05: the transaction read paths ran `include: { sender: true, receiver: true }`
 * behind authentication only, so any registered user could list the whole
 * ledger, read any named user's history, and read any transaction by id -- each
 * response carrying both parties' full `User` rows, including `password`,
 * `pin`, `phone`, `email` and `balance`.
 */
describeDb('Transactions authorization & redaction (e2e)', () => {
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
    await app.get(SystemSettingsService).getSettings();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  /** A withdrawal from A to B, carrying financial fields a stranger must not see. */
  async function seedTransfer() {
    const a = await seedUser(prisma, { balance: 5000, email: 'party-a@example.com' });
    const b = await seedUser(prisma, { balance: 0, email: 'party-b@example.com' });
    const outsider = await seedUser(prisma, { balance: 0, email: 'outsider@example.com' });

    const txn = await prisma.transaction.create({
      data: {
        senderId: a.id,
        receiverId: b.id,
        amount: 4000,
        fee: 80,
        netAmount: 3920,
        bankName: 'Private Bank',
        type: 'withdrawal',
        status: 'success',
        reference: 'TRF-CR05-1',
      },
    });

    return { a, b, outsider, txn };
  }

  it('CR-05: GET /transactions requires the manage-payments permission', async () => {
    const { outsider } = await seedTransfer();
    const token = mintToken({ sub: outsider.id, email: outsider.email });

    const res = await request(app.getHttpServer())
      .get(TX)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  it('CR-05: GET /transactions is reachable for a caller holding manage-payments', async () => {
    const { a } = await seedTransfer();
    const token = mintToken({
      sub: a.id,
      email: a.email,
      permissions: ['manage payments'],
    });

    const res = await request(app.getHttpServer())
      .get(TX)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.data.length).toBeGreaterThan(0);
  });

  it('CR-05: an outsider gets 404 (not 403) for another user history -- no enumeration', async () => {
    const { a, outsider } = await seedTransfer();
    const token = mintToken({ sub: outsider.id, email: outsider.email });

    const res = await request(app.getHttpServer())
      .get(`${TX}/${a.id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
  });

  it('CR-05: a user can still read their own history', async () => {
    const { a } = await seedTransfer();
    const token = mintToken({ sub: a.id, email: a.email });

    const res = await request(app.getHttpServer())
      .get(`${TX}/${a.id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
  });

  it('CR-05: an outsider gets 404 for a transaction they are not party to', async () => {
    const { outsider, txn } = await seedTransfer();
    const token = mintToken({ sub: outsider.id, email: outsider.email });

    const res = await request(app.getHttpServer())
      .get(`${TX}/id/${txn.id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
  });

  it('CR-05: a party can read the transaction by id', async () => {
    const { b, txn } = await seedTransfer();
    const token = mintToken({ sub: b.id, email: b.email });

    const res = await request(app.getHttpServer())
      .get(`${TX}/id/${txn.id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(txn.id);
  });

  it('CR-05: /me still works and carries no credential fields for either party', async () => {
    const { a, b } = await seedTransfer();
    const token = mintToken({ sub: a.id, email: a.email });

    const res = await request(app.getHttpServer())
      .get(`${TX}/me`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.data.length).toBe(1);

    const row = res.body.data.data[0];

    // CR-05 regression guard: a `select` naming only relations does NOT imply
    // the scalar fields in the `prisma-client` generator, so every field the
    // history screen renders is asserted explicitly.
    expect(row.id).toBeDefined();
    expect(row.amount).toBe(4000);
    expect(row.type).toBe('withdrawal');
    expect(row.status).toBe('success');
    expect(row.bankName).toBe('Private Bank');
    expect(row.senderId).toBe(a.id);
    expect(row.receiverId).toBe(b.id);
    expect(row.timestamp).toBeDefined();
    expect(row.fee).toBe(80);
    expect(row.netAmount).toBe(3920);

    for (const party of [row.sender, row.receiver]) {
      // CR-05: the whole-row include leaked all of these.
      expect(party).not.toHaveProperty('password');
      expect(party).not.toHaveProperty('pin');
      expect(party).not.toHaveProperty('phone');
      expect(party).not.toHaveProperty('email');
      expect(party).not.toHaveProperty('balance');
      // ...while the identity fields the UI renders survive.
      expect(party).toHaveProperty('id');
      expect(party).toHaveProperty('firstname');
      expect(party).toHaveProperty('lastname');
    }
    expect(row.sender.id).toBe(a.id);
    expect(row.receiver.id).toBe(b.id);
  });
});

