import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken } from './helpers/db';
import { seedContestSettings, seedPlayer } from './helpers/contest-fixtures';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { describeDb } from './helpers/describe-db';

const STAKE = 1000;
const WEBSITE = 'https://skillgap.co';

/**
 * SHARE-01 / SHARE-02 integration coverage.
 *
 * SHARE-01: every contest response (arena list, detail, my-contests, and the
 * create/accept/update responses) carries an additive `shareUrl` built
 * server-side in the canonical PLURAL shape `<WEBSITE_URL>/contests/<id>`
 * (D-03/D-07). The singular `/contest/<id>` must never be emitted.
 *
 * SHARE-02: `GET /contests/:id/preview` is anonymously reachable (no
 * Authorization header) and returns only a safe subset for a non-terminal
 * contest whose host is not soft-deleted and whose opponent is absent-or-not-
 * soft-deleted; it answers 404 for missing/settled/cancelled contests and for a
 * soft-deleted host. It deliberately does NOT require `isOpen` (review M1 /
 * D-05): a host must be able to share their own non-open contest.
 */
describeDb('Contest share/preview (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const originalWebsiteUrl = process.env.WEBSITE_URL;

  beforeAll(async () => {
    // Deterministic canonical base for `shareUrlFor` (D-07).
    process.env.WEBSITE_URL = WEBSITE;
    app = await createTestApp({
      notificationsService: { create: jest.fn() },
      mailService: { queueMail: jest.fn() },
    });
    prisma = app.get(PrismaService);
    await seedContestSettings(prisma, app.get(SystemSettingsService), {
      minStake: STAKE,
    });
  });

  afterAll(async () => {
    await app.close();
    if (originalWebsiteUrl === undefined) {
      delete process.env.WEBSITE_URL;
    } else {
      process.env.WEBSITE_URL = originalWebsiteUrl;
    }
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  const createContest = (token: string, body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .post('/api/v1/contests')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const getDetail = (contestId: string, token: string) =>
    request(app.getHttpServer())
      .get(`/api/v1/contests/${contestId}`)
      .set('Authorization', `Bearer ${token}`);

  const getList = (token: string) =>
    request(app.getHttpServer())
      .get('/api/v1/contests')
      .set('Authorization', `Bearer ${token}`);

  const getMyContests = (token: string) =>
    request(app.getHttpServer())
      .get('/api/v1/contests/my-contests')
      .set('Authorization', `Bearer ${token}`);

  const patchContest = (
    contestId: string,
    token: string,
    body: Record<string, unknown>,
  ) =>
    request(app.getHttpServer())
      .patch(`/api/v1/contests/${contestId}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const acceptContest = (contestId: string, token: string) =>
    request(app.getHttpServer())
      .post(`/api/v1/contests/${contestId}/accept`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

  /** PRECONDITION: no Authorization header — the whole point of the preview. */
  const getPreview = (contestId: string) =>
    request(app.getHttpServer()).get(`/api/v1/contests/${contestId}/preview`);

  const expectedShareUrl = (id: string) => `${WEBSITE}/contests/${id}`;

  // ---------------------------------------------------------------------------
  // SHARE-01 — additive plural `shareUrl` on every contest response
  // ---------------------------------------------------------------------------

  it('arena list items carry a plural shareUrl built from WEBSITE_URL', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });

    const created = await createContest(hostToken, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
    });
    expect(created.status).toBe(201);
    const contestId = created.body.data.id as string;

    const list = await getList(hostToken);
    expect(list.status).toBe(200);

    const items = list.body.data.data as Array<{ id: string; shareUrl: string }>;
    const found = items.find((c) => c.id === contestId);
    expect(found).toBeDefined();
    expect(found!.shareUrl).toBe(expectedShareUrl(contestId));
    // Never the singular `/contest/` path (D-03).
    expect(found!.shareUrl).not.toMatch(/\/contest\//);
    expect(JSON.stringify(list.body.data)).not.toMatch(/\/contest\//);
  });

  it('contest detail carries the plural shareUrl', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });

    const created = await createContest(hostToken, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
    });
    const contestId = created.body.data.id as string;

    const detail = await getDetail(contestId, hostToken);
    expect(detail.status).toBe(200);
    expect(detail.body.data.shareUrl).toBe(expectedShareUrl(contestId));
    expect(detail.body.data.shareUrl).not.toMatch(/\/contest\//);
  });

  it('my-contests items carry the plural shareUrl', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });

    const created = await createContest(hostToken, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
    });
    const contestId = created.body.data.id as string;

    const list = await getMyContests(hostToken);
    expect(list.status).toBe(200);
    const items = list.body.data.data as Array<{ id: string; shareUrl: string }>;
    const found = items.find((c) => c.id === contestId);
    expect(found).toBeDefined();
    expect(found!.shareUrl).toBe(expectedShareUrl(contestId));
  });

  it('create / accept / update responses each carry the plural shareUrl', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const invitee = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });
    const inviteeToken = mintToken({ sub: invitee.id, email: invitee.email });

    const created = await createContest(hostToken, {
      stake: STAKE,
      game: 'FIFA',
      opponentId: invitee.id,
    });
    expect(created.status).toBe(201);
    const contestId = created.body.data.id as string;
    expect(created.body.data.shareUrl).toBe(expectedShareUrl(contestId));

    const updated = await patchContest(contestId, hostToken, {
      description: 'updated description',
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.shareUrl).toBe(expectedShareUrl(contestId));

    const accepted = await acceptContest(contestId, inviteeToken);
    expect(accepted.status).toBe(201);
    expect(accepted.body.data.shareUrl).toBe(expectedShareUrl(contestId));
  });

  // ---------------------------------------------------------------------------
  // SHARE-02 — public availability-gated preview (safe subset only)
  // ---------------------------------------------------------------------------

  it('preview is reachable without a token and returns ONLY the safe subset', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });
    const category = await prisma.category.create({
      data: {
        name: `FIFA-${Date.now()}`,
        image: 'https://res.cloudinary.com/demo/image/upload/fifa.png',
      },
    });

    const created = await createContest(hostToken, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
      categoryId: category.id,
    });
    const contestId = created.body.data.id as string;

    // No Authorization header is set on this request.
    const res = await getPreview(contestId);
    expect(res.status).toBe(200);

    const body = res.body.data as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(
      [
        'category',
        'host',
        'id',
        'imageUrl',
        'isOpen',
        'participantCount',
        'settled',
        'stake',
        'state',
      ].sort(),
    );

    expect(body.id).toBe(contestId);
    expect(body.state).toBe('pending');
    expect(body.settled).toBe(false);
    expect(body.isOpen).toBe(true);
    expect(body.stake).toBe(STAKE);

    // host exposes only username + image.
    expect(Object.keys(body.host as object).sort()).toEqual(['image', 'username']);
    // category exposes only id + name + image.
    expect(Object.keys(body.category as object).sort()).toEqual([
      'id',
      'image',
      'name',
    ]);

    // No sensitive key may appear anywhere in the payload.
    for (const forbidden of [
      'stakeHeld',
      'referee',
      'hiddenBy',
      'votes',
      'chat',
      'email',
      'phone',
      'paystackSecretKey',
      'cloudinaryApiSecret',
      'participants',
    ]) {
      expect(body).not.toHaveProperty(forbidden);
    }
    // ...and no financial/participant/referee field leaks into a value.
    const serialized = JSON.stringify(body).toLowerCase();
    for (const forbidden of ['stakeheld', 'referee', 'hiddenby']) {
      expect(serialized).not.toContain(forbidden);
    }
    // The host sub-object never carries a credential/contact field.
    expect(body.host).not.toHaveProperty('email');
    expect(body.host).not.toHaveProperty('phone');
  });

  it('participantCount counts accepted participants only', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const invitee = await seedPlayer(prisma, { balance: STAKE * 5 });
    const pending = await seedPlayer(prisma, { balance: STAKE * 5 });

    const contest = await prisma.contest.create({
      data: {
        hostId: host.id,
        stake: STAKE,
        escrowTotal: STAKE * 2,
        state: 'active',
        settled: false,
        isOpen: true,
        isGroup: false,
        isTeamBased: false,
        participants: {
          create: [
            { userId: host.id, status: 'accepted', stakeHeld: STAKE },
            { userId: invitee.id, status: 'accepted', stakeHeld: STAKE },
            { userId: pending.id, status: 'pending', stakeHeld: 0 },
          ],
        },
      },
    });

    const acceptedCount = await prisma.contestParticipant.count({
      where: { contestId: contest.id, status: 'accepted' },
    });
    expect(acceptedCount).toBe(2);

    const res = await getPreview(contest.id);
    expect(res.status).toBe(200);
    expect(res.body.data.participantCount).toBe(2);
  });

  it('preview of a live-host, non-terminal, isOpen:false contest still returns 200 (M1/D-05)', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const invitee = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });

    const created = await createContest(hostToken, {
      stake: STAKE,
      game: 'FIFA',
      opponentId: invitee.id,
    });
    const contestId = created.body.data.id as string;
    expect(created.body.data.isOpen).toBe(false);

    const res = await getPreview(contestId);
    expect(res.status).toBe(200);
    expect(res.body.data.isOpen).toBe(false);
  });

  it('preview returns 404 for an unknown id', async () => {
    const res = await getPreview('00000000-0000-0000-0000-000000000000');
    expect(res.status).toBe(404);
  });

  it('preview returns 404 for a settled contest', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });
    const created = await createContest(hostToken, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
    });
    const contestId = created.body.data.id as string;

    await prisma.contest.update({ where: { id: contestId }, data: { settled: true } });

    const res = await getPreview(contestId);
    expect(res.status).toBe(404);
  });

  it('preview returns 404 for a cancelled contest', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });
    const created = await createContest(hostToken, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
    });
    const contestId = created.body.data.id as string;

    await prisma.contest.update({
      where: { id: contestId },
      data: { state: 'cancelled' },
    });

    const res = await getPreview(contestId);
    expect(res.status).toBe(404);
  });

  it('preview returns 404 for a completed contest', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });
    const created = await createContest(hostToken, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
    });
    const contestId = created.body.data.id as string;

    await prisma.contest.update({
      where: { id: contestId },
      data: { state: 'completed' },
    });

    const res = await getPreview(contestId);
    expect(res.status).toBe(404);
  });

  it('preview returns 404 when the host is soft-deleted', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });
    const created = await createContest(hostToken, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
    });
    const contestId = created.body.data.id as string;

    await prisma.user.update({
      where: { id: host.id },
      data: { deletedAt: new Date() },
    });

    const res = await getPreview(contestId);
    expect(res.status).toBe(404);
  });
});
