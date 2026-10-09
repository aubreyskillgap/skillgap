import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { seedPlayer, seedActiveContest } from './helpers/contest-fixtures';
import { describeDb } from './helpers/describe-db';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * CHAT-02 e2e coverage for the additive `lastGame` field on the profile detail
 * responses (`GET /users/:id` and `GET /users/username/:username`, plan 04-02).
 *
 * `lastGame` is derived from the most recent contest the profile owner hosted or
 * accepted into (any state) and is profile-detail-only — directory rows stay
 * lean (Phase 3 D-15/D-16).
 */
describeDb('Users last game (e2e) — CHAT-02', () => {
  let app: INestApplication;
  let prisma: PrismaService;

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

  const getById = (token: string, id: string) =>
    request(app.getHttpServer())
      .get(`/api/v1/users/${id}`)
      .set('Authorization', `Bearer ${token}`);

  const getByUsername = (token: string, username: string) =>
    request(app.getHttpServer())
      .get(`/api/v1/users/username/${username}`)
      .set('Authorization', `Bearer ${token}`);

  const getDirectory = (token: string) =>
    request(app.getHttpServer())
      .get('/api/v1/users/directory')
      .set('Authorization', `Bearer ${token}`);

  const settledContest = (
    hostId: string,
    opponentId: string,
    winnerId: string | null,
  ) =>
    prisma.contest.create({
      data: {
        hostId,
        opponentId,
        stake: 100,
        escrowTotal: 200,
        state: 'completed',
        settled: true,
        winnerId,
        participants: {
          create: [
            { userId: hostId, status: 'accepted', stakeHeld: 100 },
            { userId: opponentId, status: 'accepted', stakeHeld: 100 },
          ],
        },
      },
    });

  it('exposes lastGame on the profile detail (host) and on the username route', async () => {
    const viewer = await seedUser(prisma);
    const owner = await seedPlayer(prisma, { username: 'owner_player' });
    const opponent = await seedPlayer(prisma, { username: 'opponent_player' });
    const contest = await seedActiveContest(prisma, {
      hostId: owner.id,
      opponentId: opponent.id,
      stake: 100,
    });
    const token = mintToken({ sub: viewer.id, email: viewer.email });

    const byId = await getById(token, owner.id);
    expect(byId.status).toBe(200);
    expect(byId.body.data.lastGame).toEqual(
      expect.objectContaining({
        contestId: contest.id,
        opponentUsername: 'opponent_player',
        state: 'active',
        viewable: true,
      }),
    );
    expect(byId.body.data.lastGame.outcome).toBeUndefined();

    const byUsername = await getByUsername(token, owner.username);
    expect(byUsername.status).toBe(200);
    expect(byUsername.body.data.lastGame).toEqual(
      expect.objectContaining({ contestId: contest.id }),
    );
  });

  it('returns lastGame null (not an error) when the player has no contest', async () => {
    const viewer = await seedUser(prisma);
    const loner = await seedPlayer(prisma);
    const token = mintToken({ sub: viewer.id, email: viewer.email });

    const res = await getById(token, loner.id);
    expect(res.status).toBe(200);
    expect(res.body.data.lastGame).toBeNull();
  });

  it('maps outcome won/lost for settled 1v1 contests and omits it when unsettled', async () => {
    const viewer = await seedUser(prisma);
    const winner = await seedPlayer(prisma);
    const loser = await seedPlayer(prisma);
    const other = await seedPlayer(prisma);
    const token = mintToken({ sub: viewer.id, email: viewer.email });

    await settledContest(winner.id, loser.id, winner.id);
    await settledContest(loser.id, other.id, other.id);
    await seedActiveContest(prisma, {
      hostId: other.id,
      opponentId: winner.id,
      stake: 50,
    });

    const winnerRes = await getById(token, winner.id);
    // Winner's most recent contest is the unsettled one -> outcome omitted.
    expect(winnerRes.body.data.lastGame.outcome).toBeUndefined();

    const loserRes = await getById(token, loser.id);
    expect(loserRes.body.data.lastGame.outcome).toBe('lost');
  });

  it('marks a 1v1 contest won correctly for the settled winner', async () => {
    const viewer = await seedUser(prisma);
    const winner = await seedPlayer(prisma);
    const loser = await seedPlayer(prisma);
    const token = mintToken({ sub: viewer.id, email: viewer.email });

    await settledContest(winner.id, loser.id, winner.id);

    const res = await getById(token, winner.id);
    expect(res.body.data.lastGame.outcome).toBe('won');
  });

  it('derives viewable from the viewer (hidden-for-viewer is not tappable)', async () => {
    const viewer1 = await seedUser(prisma);
    const viewer2 = await seedUser(prisma);
    const owner = await seedPlayer(prisma);
    const opponent = await seedPlayer(prisma);

    const contest = await prisma.contest.create({
      data: {
        hostId: owner.id,
        opponentId: opponent.id,
        stake: 100,
        state: 'active',
        hiddenBy: [viewer1.id],
        participants: {
          create: [
            { userId: owner.id, status: 'accepted', stakeHeld: 100 },
            { userId: opponent.id, status: 'accepted', stakeHeld: 100 },
          ],
        },
      },
    });

    const token1 = mintToken({ sub: viewer1.id, email: viewer1.email });
    const token2 = mintToken({ sub: viewer2.id, email: viewer2.email });

    const hidden = await getById(token1, owner.id);
    expect(hidden.body.data.lastGame.contestId).toBe(contest.id);
    expect(hidden.body.data.lastGame.viewable).toBe(false);

    const visible = await getById(token2, owner.id);
    expect(visible.body.data.lastGame.contestId).toBe(contest.id);
    expect(visible.body.data.lastGame.viewable).toBe(true);
  });

  it('does NOT add lastGame to directory rows', async () => {
    const caller = await seedUser(prisma);
    const owner = await seedPlayer(prisma);
    const opponent = await seedPlayer(prisma);
    await seedActiveContest(prisma, {
      hostId: owner.id,
      opponentId: opponent.id,
      stake: 100,
    });
    const token = mintToken({ sub: caller.id, email: caller.email });

    const res = await getDirectory(token);
    expect(res.status).toBe(200);
    const rows = res.body.data.data as Array<Record<string, unknown>>;
    const row = rows.find((r) => r.id === owner.id);
    expect(row).toBeDefined();
    expect(row).not.toHaveProperty('lastGame');
    expect(row!.lastGame).toBeUndefined();
  });

  it('surfaces an accepted participant (not host) and resolves the host as the opponent', async () => {
    const viewer = await seedUser(prisma);
    const host = await seedPlayer(prisma, { username: 'the_host' });
    const participant = await seedPlayer(prisma);
    await seedActiveContest(prisma, {
      hostId: host.id,
      opponentId: participant.id,
      stake: 100,
    });
    const token = mintToken({ sub: viewer.id, email: viewer.email });

    const res = await getById(token, participant.id);
    expect(res.body.data.lastGame.opponentUsername).toBe('the_host');
  });

  describe('team contests (winnerTeamId)', () => {
    const seedTeamContest = async (
      winnerCaptainId: string,
      loserCaptainId: string,
      winnerTeamIdSet: boolean,
    ) => {
      const contest = await prisma.contest.create({
        data: {
          hostId: winnerCaptainId,
          stake: 100,
          escrowTotal: 200,
          isTeamBased: true,
          state: 'completed',
          settled: true,
        },
      });
      const winTeam = await prisma.contestTeam.create({
        data: { contestId: contest.id, teamName: 'A', teamIndex: 0 },
      });
      const loseTeam = await prisma.contestTeam.create({
        data: { contestId: contest.id, teamName: 'B', teamIndex: 1 },
      });
      await prisma.contestParticipant.createMany({
        data: [
          {
            contestId: contest.id,
            userId: winnerCaptainId,
            status: 'accepted',
            teamId: winTeam.id,
          },
          {
            contestId: contest.id,
            userId: loserCaptainId,
            status: 'accepted',
            teamId: loseTeam.id,
          },
        ],
      });
      if (winnerTeamIdSet) {
        await prisma.contest.update({
          where: { id: contest.id },
          data: { winnerTeamId: winTeam.id },
        });
      }
      return contest;
    };

    it('reports won for a winning-team member and lost for the other team (winnerId null)', async () => {
      const viewer = await seedUser(prisma);
      const winnerCaptain = await seedPlayer(prisma);
      const loserCaptain = await seedPlayer(prisma);
      await seedTeamContest(winnerCaptain.id, loserCaptain.id, true);
      const token = mintToken({ sub: viewer.id, email: viewer.email });

      const wonRes = await getById(token, winnerCaptain.id);
      expect(wonRes.body.data.lastGame.outcome).toBe('won');

      const lostRes = await getById(token, loserCaptain.id);
      expect(lostRes.body.data.lastGame.outcome).toBe('lost');
    });

    it('omits outcome for a settled team contest whose winnerTeamId is also null', async () => {
      const viewer = await seedUser(prisma);
      const captain = await seedPlayer(prisma);
      const other = await seedPlayer(prisma);
      await seedTeamContest(captain.id, other.id, false);
      const token = mintToken({ sub: viewer.id, email: viewer.email });

      const res = await getById(token, captain.id);
      expect(res.body.data.lastGame.outcome).toBeUndefined();
    });
  });
});
