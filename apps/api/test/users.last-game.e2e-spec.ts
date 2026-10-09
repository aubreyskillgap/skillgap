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
});
