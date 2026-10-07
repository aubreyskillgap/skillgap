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
 * filtered out and the page would be empty (review M2). Ordering is forced by
 * writing `isOnline`/`openToContest`/`lastActiveAt` directly on the seeded rows.
 */
describeDb('Users directory (e2e) — USERS-01/02/03', () => {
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

  const listIds = (res: request.Response): string[] =>
    (res.body.data.data as Array<{ id: string }>).map((r) => r.id);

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

  it('excludes the caller and a mutually-blocked user, keeping other players', async () => {
    const caller = await seedUser(prisma);
    const blocked = await seedPlayer(prisma);
    const eligible = await seedPlayer(prisma);

    await prisma.userBlock.create({
      data: { blockerId: caller.id, blockedId: blocked.id },
    });

    const token = mintToken({ sub: caller.id, email: caller.email });
    const res = await getDirectory(token);
    expect(res.status).toBe(200);

    const ids = listIds(res);
    expect(ids).not.toContain(caller.id);
    expect(ids).not.toContain(blocked.id);
    expect(ids).toContain(eligible.id);
  });

  it('orders online, then offline open-to-contest, then offline non-open', async () => {
    const caller = await seedUser(prisma);
    const online = await seedPlayer(prisma);
    const offlineOpen = await seedPlayer(prisma);
    const offlineNotOpen = await seedPlayer(prisma);

    await prisma.user.update({
      where: { id: online.id },
      data: { isOnline: true, openToContest: true },
    });
    await prisma.user.update({
      where: { id: offlineOpen.id },
      data: { isOnline: false, openToContest: true, lastActiveAt: new Date() },
    });
    await prisma.user.update({
      where: { id: offlineNotOpen.id },
      data: { isOnline: false, openToContest: false, lastActiveAt: new Date() },
    });

    const token = mintToken({ sub: caller.id, email: caller.email });
    const res = await getDirectory(token);
    expect(res.status).toBe(200);

    const ids = listIds(res);
    const idx = (id: string) => ids.indexOf(id);
    expect(idx(online.id)).toBeGreaterThanOrEqual(0);
    expect(idx(online.id)).toBeLessThan(idx(offlineOpen.id));
    expect(idx(offlineOpen.id)).toBeLessThan(idx(offlineNotOpen.id));
  });

  it('pages with a keyset cursor without repeats or drops; final page ends the cursor', async () => {
    const caller = await seedUser(prisma);
    const seeded: string[] = [];
    for (let i = 0; i < 5; i++) {
      const player = await seedPlayer(prisma);
      await prisma.user.update({
        where: { id: player.id },
        data: {
          isOnline: false,
          openToContest: true,
          lastActiveAt: new Date(Date.now() - i * 60_000),
        },
      });
      seeded.push(player.id);
    }
    const token = mintToken({ sub: caller.id, email: caller.email });

    const seen: string[] = [];
    let cursor: string | null = null;
    let meta: { nextCursor: string | null; hasNextPage: boolean } | null = null;
    let pages = 0;

    do {
      const query = cursor
        ? `?limit=2&cursor=${encodeURIComponent(cursor)}`
        : '?limit=2';
      const res = await getDirectory(token, query);
      expect(res.status).toBe(200);

      seen.push(...listIds(res));
      meta = res.body.data.meta as {
        nextCursor: string | null;
        hasNextPage: boolean;
      };
      cursor = meta.nextCursor;
      pages++;
    } while (cursor && pages < 10);

    expect(pages).toBeLessThan(10);
    // No repeats and no dropped rows: the union is exactly the eligible set.
    expect(new Set(seen).size).toBe(seen.length);
    expect(new Set(seen)).toEqual(new Set(seeded));
    // The final page carries no cursor so the client cannot over-fetch.
    expect(meta!.nextCursor).toBeNull();
    expect(meta!.hasNextPage).toBe(false);

    // Malformed cursor is a 400, never a 500.
    const bad = await getDirectory(token, '?cursor=!!!not-base64!!!');
    expect(bad.status).toBe(400);
  });

  it('mirrors POST /users/preferences openToContest into the User column', async () => {
    const caller = await seedPlayer(prisma);
    // Column defaults true; make the false write observable.
    await prisma.user.update({
      where: { id: caller.id },
      data: { openToContest: true },
    });
    const token = mintToken({ sub: caller.id, email: caller.email });

    const res = await request(app.getHttpServer())
      .post('/api/v1/users/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send({ openToContest: false });
    expect(res.status).toBe(201);

    const row = await prisma.user.findUnique({ where: { id: caller.id } });
    expect(row?.openToContest).toBe(false);
    // `preferences` stays canonical for shipped clients.
    expect((row?.preferences as { openToContest?: boolean } | null)?.openToContest).toBe(
      false,
    );
  });
});
