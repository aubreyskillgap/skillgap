import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { seedPlayer } from './helpers/contest-fixtures';
import { describeDb } from './helpers/describe-db';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * USERS-01/USERS-02/USERS-03 e2e coverage for `GET /users/directory` (03-02).
 *
 * Every eligible directory participant is seeded through `seedPlayer`, which
 * attaches the `user` role that `baseWhere.roles.some.role.name='user'`
 * requires — `seedUser` inserts no role, so a player seeded with it would be
 * filtered out and the page would be empty (review M2).
 */
describeDb('Users directory (e2e) — USERS-01', () => {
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

  const getDirectory = (token: string, query = '') =>
    request(app.getHttpServer())
      .get(`/api/v1/users/directory${query}`)
      .set('Authorization', `Bearer ${token}`);

  it('returns a non-empty page of players with isOnline/openToContest on each row', async () => {
    const caller = await seedUser(prisma);
    const player = await seedPlayer(prisma);
    const token = mintToken({ sub: caller.id, email: caller.email });

    const res = await getDirectory(token);
    expect(res.status).toBe(200);

    const data = res.body.data.data as Array<Record<string, unknown>>;
    expect(Array.isArray(data)).toBe(true);
    expect(data.length).toBeGreaterThan(0);

    const row = data.find((r) => r.id === player.id);
    expect(row).toBeDefined();
    expect(row).toHaveProperty('isOnline');
    expect(row).toHaveProperty('openToContest');

    expect(res.body.data.meta).toEqual(
      expect.objectContaining({ hasNextPage: false, nextCursor: null }),
    );
  });
});
