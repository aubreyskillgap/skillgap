import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken } from './helpers/db';
import { seedContestSettings, seedPlayer } from './helpers/contest-fixtures';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { ContestsService } from '../src/modules/contests/contests.service';
import { describeDb } from './helpers/describe-db';

const STAKE = 1000;

/**
 * Regression coverage for "cancelled contests still visible in the Arena list".
 *
 * Root cause: `cancelContest` wrote only `state: 'cancelled'` (plus `hiddenBy`
 * for the host) and the public list queries filtered on `settled:false &&
 * isOpen:true` with no `state` predicate, so a cancelled row kept matching the
 * Arena list and the Highest Stake row forever.
 *
 * Fixed behaviour asserted here:
 *  - cancelling clears `isOpen`, so new cancellations stop matching the public
 *    predicate at the write site;
 *  - the public queries ALSO exclude `state: 'cancelled'`, so rows cancelled
 *    before the fix (still `isOpen: true` in the DB) are excluded at read time;
 *  - the detail endpoint stays reachable and reports `state: 'cancelled'` with
 *    `isOpen: false` (no "Cancelled + Open" contradiction);
 *  - `getTopContests` (trending category counts) ignores cancelled rows too.
 */
describeDb('Cancelled contests leave public lists (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let contestsService: ContestsService;

  beforeAll(async () => {
    app = await createTestApp({
      notificationsService: { create: jest.fn() },
      mailService: { queueMail: jest.fn() },
    });
    prisma = app.get(PrismaService);
    contestsService = app.get(ContestsService);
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

  const cancelContest = (contestId: string, token: string) =>
    request(app.getHttpServer())
      .delete(`/api/v1/contests/${contestId}`)
      .set('Authorization', `Bearer ${token}`);

  const getList = (token: string) =>
    request(app.getHttpServer())
      .get('/api/v1/contests')
      .set('Authorization', `Bearer ${token}`);

  const getHighestStakes = (token: string) =>
    request(app.getHttpServer())
      .get('/api/v1/contests/highest-stakes')
      .set('Authorization', `Bearer ${token}`);

  const getDetail = (contestId: string, token: string) =>
    request(app.getHttpServer())
      .get(`/api/v1/contests/${contestId}`)
      .set('Authorization', `Bearer ${token}`);

  it('a host-cancelled open contest disappears from both public lists', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const token = mintToken({ sub: host.id, email: host.email });

    const created = await createContest(token, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
    });
    expect(created.status).toBe(201);
    const contestId = created.body.data.id as string;

    // Sanity: it is publicly listed before cancellation.
    const before = await getList(token);
    expect(
      (before.body.data.data as Array<{ id: string }>).some((c) => c.id === contestId),
    ).toBe(true);

    const cancelled = await cancelContest(contestId, token);
    expect(cancelled.status).toBe(200);

    const list = await getList(token);
    expect(list.status).toBe(200);
    expect(
      (list.body.data.data as Array<{ id: string }>).some((c) => c.id === contestId),
    ).toBe(false);

    const highest = await getHighestStakes(token);
    expect(highest.status).toBe(200);
    expect(
      (highest.body.data.data as Array<{ id: string }>).some((c) => c.id === contestId),
    ).toBe(false);

    // The write site cleared `isOpen` alongside `state`.
    const row = await prisma.contest.findUnique({ where: { id: contestId } });
    expect(row?.state).toBe('cancelled');
    expect(row?.isOpen).toBe(false);
  });

  it('the cancelled contest stays reachable by id and no longer reports Open', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const token = mintToken({ sub: host.id, email: host.email });

    const created = await createContest(token, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
    });
    const contestId = created.body.data.id as string;

    expect((await cancelContest(contestId, token)).status).toBe(200);

    const detail = await getDetail(contestId, token);
    expect(detail.status).toBe(200);
    expect(detail.body.data.state).toBe('cancelled');
    expect(detail.body.data.isOpen).toBe(false);
  });

  it('legacy cancelled rows that still have isOpen:true are excluded at read time', async () => {
    // Reproduces the pre-fix persisted shape: the write path never cleared
    // `isOpen`, so the public predicate alone would still match this row.
    const host = await seedPlayer(prisma, { balance: STAKE * 5 });
    const token = mintToken({ sub: host.id, email: host.email });
    const legacy = await prisma.contest.create({
      data: {
        hostId: host.id,
        stake: STAKE,
        escrowTotal: 0,
        state: 'cancelled',
        settled: false,
        isOpen: true,
        isGroup: false,
        isTeamBased: false,
      },
    });

    const list = await getList(token);
    expect(list.status).toBe(200);
    expect(
      (list.body.data.data as Array<{ id: string }>).some((c) => c.id === legacy.id),
    ).toBe(false);

    const highest = await getHighestStakes(token);
    expect(highest.status).toBe(200);
    expect(
      (highest.body.data.data as Array<{ id: string }>).some((c) => c.id === legacy.id),
    ).toBe(false);
  });

  it('cancelling does not hide other live contests from the same host', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 10 });
    const token = mintToken({ sub: host.id, email: host.email });

    const cancelled = await createContest(token, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
      description: 'to be cancelled',
    });
    const live = await createContest(token, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
      description: 'should stay listed',
    });

    expect((await cancelContest(cancelled.body.data.id as string, token)).status).toBe(200);

    const list = await getList(token);
    const ids = (list.body.data.data as Array<{ id: string }>).map((c) => c.id);
    expect(ids).toContain(live.body.data.id);
    expect(ids).not.toContain(cancelled.body.data.id);
  });

  it('getTopContests ignores cancelled contests when counting a category', async () => {
    const host = await seedPlayer(prisma, { balance: STAKE * 10 });
    const token = mintToken({ sub: host.id, email: host.email });
    const category = await prisma.category.create({
      data: {
        name: `Cancelled-${Date.now()}`,
        image: 'https://res.cloudinary.com/demo/image/upload/cat.png',
      },
    });

    const live = await createContest(token, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
      categoryId: category.id,
      description: 'live',
    });
    expect(live.status).toBe(201);

    const cancelled = await createContest(token, {
      stake: STAKE,
      game: 'FIFA',
      isOpen: true,
      categoryId: category.id,
      description: 'cancelled',
    });
    expect((await cancelContest(cancelled.body.data.id as string, token)).status).toBe(200);

    const top = await contestsService.getTopContests();
    const entry = top.find((c) => c.id === category.id);
    // The category has one live contest in it; the cancelled one must not add
    // a second count or a second user.
    expect(entry).toBeDefined();
    expect(entry!.contests).toBe(1);
    expect(entry!.users).toBe(1);
  });
});
