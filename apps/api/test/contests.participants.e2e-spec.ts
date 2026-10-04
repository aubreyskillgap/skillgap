import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken } from './helpers/db';
import { seedContestSettings, seedPlayer } from './helpers/contest-fixtures';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { describeDb } from './helpers/describe-db';

const STAKE = 1000;

/**
 * CNT-01 / D-16 integration coverage: contest responses serialize accepted
 * participants only. Pending `ContestParticipant` rows stay in the database as
 * the persisted invite record (accept authorization + invite notifications),
 * but a serialized `participants` array must never report an invitee who has
 * not accepted.
 */
describeDb('Contest participant counts (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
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
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  const createContest = (token: string, body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .post('/api/v1/contests')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const accept = (contestId: string, token: string) =>
    request(app.getHttpServer())
      .post(`/api/v1/contests/${contestId}/accept`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

  const patchContest = (contestId: string, token: string, body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .patch(`/api/v1/contests/${contestId}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const getContest = (contestId: string, token: string) =>
    request(app.getHttpServer())
      .get(`/api/v1/contests/${contestId}`)
      .set('Authorization', `Bearer ${token}`);

  const getMyContests = (token: string) =>
    request(app.getHttpServer())
      .get('/api/v1/contests/my-contests')
      .set('Authorization', `Bearer ${token}`);

  const startContest = (contestId: string, token: string) =>
    request(app.getHttpServer())
      .post(`/api/v1/contests/${contestId}/start`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

  /**
   * A group contest created through the API with two explicit invites and no
   * accepts yet: the host is `accepted`, both invitees are `pending`. Shared so
   * the group accept-response case and the start-guard case reuse one fixture.
   */
  async function seedGroupContestWithTwoInvitees() {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const inviteeA = await seedPlayer(prisma, { balance: STAKE * 5 });
    const inviteeB = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });

    const res = await createContest(hostToken, {
      stake: STAKE,
      game: 'FIFA',
      isGroup: true,
      opponentIds: [inviteeA.id, inviteeB.id],
    });
    expect(res.status).toBe(201);

    return { contestId: res.body.data.id as string, host, inviteeA, inviteeB, hostToken };
  }

  it('create-contest counts only the accepted host, then grows on accept', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const invitee = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });
    const inviteeToken = mintToken({ sub: invitee.id, email: invitee.email });

    const createRes = await createContest(hostToken, {
      stake: STAKE,
      game: 'FIFA',
      opponentId: invitee.id,
    });
    expect(createRes.status).toBe(201);

    // Created with one invitee: the serialized count is 1 (the host only).
    expect(createRes.body.data.participants).toBeInstanceOf(Array);
    expect(createRes.body.data.participants).toHaveLength(1);
    expect(createRes.body.data.participants[0].userId).toBe(host.id);

    // The database still holds both rows — the invite is the persisted record.
    const rows = await prisma.contestParticipant.findMany({
      where: { contestId: createRes.body.data.id },
    });
    expect(rows).toHaveLength(2);
    const statusByUser = new Map(rows.map((row) => [row.userId, row.status]));
    expect(statusByUser.get(host.id)).toBe('accepted');
    expect(statusByUser.get(invitee.id)).toBe('pending');

    // The count grows only when the invitee accepts.
    const acceptRes = await accept(createRes.body.data.id, inviteeToken);
    expect(acceptRes.status).toBe(201);

    const detail = await getContest(createRes.body.data.id, hostToken);
    expect(detail.status).toBe(200);
    expect(detail.body.data.participants).toHaveLength(2);
  });

  it('accept response on a group contest excludes the still-pending invitee', async () => {
    const { contestId, host, inviteeA, inviteeB } = await seedGroupContestWithTwoInvitees();
    const inviteeAToken = mintToken({ sub: inviteeA.id, email: inviteeA.email });

    const acceptRes = await accept(contestId, inviteeAToken);
    expect(acceptRes.status).toBe(201);

    const participants = acceptRes.body.data.participants as Array<{
      userId: string;
      status: string;
    }>;
    expect(Array.isArray(participants)).toBe(true);
    // Host + the one accepting invitee = the accepted count.
    expect(participants).toHaveLength(2);
    expect(participants.every((p) => p.status === 'accepted')).toBe(true);
    // The invitee who never accepted must not be reported as a participant.
    expect(participants.map((p) => p.userId)).not.toContain(inviteeB.id);
    expect(participants.map((p) => p.userId)).toEqual(
      expect.arrayContaining([host.id, inviteeA.id]),
    );

    // ...but the pending invite row survives the accept as the invite record.
    const stillPending = await prisma.contestParticipant.findFirst({
      where: { contestId, userId: inviteeB.id },
    });
    expect(stillPending?.status).toBe('pending');
  });

  it('update response serializes accepted members only', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const invitee = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });

    const createRes = await createContest(hostToken, {
      stake: STAKE,
      game: 'FIFA',
      opponentId: invitee.id,
    });
    expect(createRes.status).toBe(201);

    const patchRes = await patchContest(createRes.body.data.id, hostToken, {
      description: 'updated description',
    });
    expect(patchRes.status).toBe(200);

    const participants = patchRes.body.data.participants as Array<{ status: string }>;
    expect(Array.isArray(participants)).toBe(true);
    expect(participants).toHaveLength(1);
    expect(participants.every((p) => p.status === 'accepted')).toBe(true);
  });

  it('start rejects a group contest until 2 members have accepted', async () => {
    const { contestId, hostToken, inviteeA } = await seedGroupContestWithTwoInvitees();

    // Host accepted + two pending invitees: only 1 accepted -> cannot start.
    const blocked = await startContest(contestId, hostToken);
    expect(blocked.status).toBe(400);
    expect(blocked.body.message).toBe('Cannot start a contest with less than 2 participants');

    // One invitee accepts: now host + inviteeA = 2 accepted -> starts.
    const inviteeAToken = mintToken({ sub: inviteeA.id, email: inviteeA.email });
    const acceptRes = await accept(contestId, inviteeAToken);
    expect(acceptRes.status).toBe(201);

    const started = await startContest(contestId, hostToken);
    expect(started.status).toBe(201);

    const contest = await prisma.contest.findUnique({ where: { id: contestId } });
    expect(contest?.state).toBe('active');
  });

  it('filters historical pending rows at read time (detail + list)', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const invitee = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });

    // Seed directly (bypasses createContest) to model a pre-existing contest
    // whose pending invite row predates the read-time filter.
    const contest = await prisma.contest.create({
      data: {
        hostId: host.id,
        opponentId: invitee.id,
        stake: STAKE,
        escrowTotal: STAKE,
        state: 'pending',
        settled: false,
        isOpen: false,
        isGroup: false,
        isTeamBased: false,
        participants: {
          create: [
            { userId: host.id, status: 'accepted', stakeHeld: STAKE },
            { userId: invitee.id, status: 'pending', stakeHeld: 0 },
          ],
        },
      },
    });

    const detail = await getContest(contest.id, hostToken);
    expect(detail.status).toBe(200);
    expect(detail.body.data.participants).toHaveLength(1);
    expect(detail.body.data.participants[0].userId).toBe(host.id);

    const list = await getMyContests(hostToken);
    expect(list.status).toBe(200);
    const items = list.body.data.data as Array<{
      id: string;
      participants: Array<{ userId: string }>;
    }>;
    const found = items.find((c) => c.id === contest.id);
    expect(found).toBeDefined();
    expect(found!.participants).toHaveLength(1);
    expect(found!.participants[0].userId).toBe(host.id);
  });

  it('leaves open/arena contests unaffected (no pending rows)', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const hostToken = mintToken({ sub: host.id, email: host.email });

    const createRes = await createContest(hostToken, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.isOpen).toBe(true);

    const rows = await prisma.contestParticipant.findMany({
      where: { contestId: createRes.body.data.id },
    });
    expect(rows).toHaveLength(1);
    expect(rows.every((r) => r.status === 'accepted')).toBe(true);

    expect(createRes.body.data.participants).toHaveLength(1);
    const detail = await getContest(createRes.body.data.id, hostToken);
    expect(detail.body.data.participants).toHaveLength(1);
    expect(detail.body.data.participants[0].status).toBe('accepted');
  });
});
