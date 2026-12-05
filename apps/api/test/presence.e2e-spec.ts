import { INestApplication } from '@nestjs/common';
import { io as ioc, Socket as ClientSocket } from 'socket.io-client';
import Redis from 'ioredis';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { PresenceService } from '../src/modules/events/presence.service';
import { describeDb } from './helpers/describe-db';

// Booting the full AppModule + a real ioredis connection is slow on this
// checkout; give the suite headroom (per-test default stays bounded).
jest.setTimeout(60_000);

/**
 * USERS-02 presence heartbeat/TTL (e2e) — real Redis + real Postgres.
 *
 * Connect is the primary online signal (a connected client is online even if it
 * never heartbeats — already-shipped builds must not regress). A heartbeat opens
 * a user-level TTL lease and marks the socket heartbeat-managed; a lapsed lease
 * is reconciled back offline by `sweepExpired()`. A live non-managed socket
 * (a second device, or a shipped build) always exempts the user from demotion.
 */
describeDb('Presence heartbeat/TTL (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let presence: PresenceService;
  let redis: Redis;
  let baseUrl: string;

  const openSockets: ClientSocket[] = [];

  type PresenceUpdate = { userId: string; status: 'online' | 'offline' };

  const connect = (token: string): ClientSocket => {
    const socket = ioc(`${baseUrl}/notifications`, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    openSockets.push(socket);
    return socket;
  };

  const onceEvent = <T = any>(socket: ClientSocket, event: string): Promise<T> =>
    new Promise<T>((resolve) => {
      socket.once(event, (...args: any[]) => resolve(args[0] as T));
    });

  const emitAck = <T = any>(socket: ClientSocket, event: string): Promise<T> =>
    new Promise<T>((resolve) => {
      socket.emit(event, (response: T) => resolve(response));
    });

  const waitFor = async <T>(
    predicate: () => Promise<T | null | false> | T | null | false,
    timeout = 5000,
    interval = 50,
  ): Promise<T> => {
    const start = Date.now();
    for (;;) {
      const value = await predicate();
      if (value) return value as T;
      if (Date.now() - start > timeout) {
        throw new Error('waitFor: condition not met within timeout');
      }
      await new Promise((resolve) => setTimeout(resolve, interval));
    }
  };

  const flushPresenceKeys = async () => {
    const leaseKeys = await redis.keys('presence:*');
    const managedKeys = await redis.keys('presence_managed:*');
    const socketKeys = await redis.keys('user_sockets:*');
    const all = ['online_users', ...leaseKeys, ...managedKeys, ...socketKeys];
    if (all.length > 0) {
      await redis.del(...all);
    }
  };

  const isOnlineInDb = async (userId: string): Promise<boolean | null> => {
    const row = await prisma.user.findUnique({ where: { id: userId } });
    return row ? row.isOnline : null;
  };

  /**
   * A separate user socket that has joined `presence:subscribers` and awaited
   * the subscribe ack, so the connect-time broadcast of a subject socket
   * connects *after* the room join is committed (a socket cannot observe its
   * own connect broadcast).
   */
  const connectObserver = async () => {
    const user = await seedUser(prisma);
    const socket = connect(mintToken({ sub: user.id, email: user.email }));
    await onceEvent(socket, 'connect');
    const ack = await emitAck<{ subscribed: boolean }>(socket, 'presence:subscribe');
    expect(ack).toEqual({ subscribed: true });

    const updates: PresenceUpdate[] = [];
    socket.on('presence:update', (update: PresenceUpdate) => updates.push(update));
    return { user, socket, updates };
  };

  const subjectOnlineUpdate = (updates: PresenceUpdate[], userId: string) =>
    updates.find((update) => update.userId === userId && update.status === 'online') ?? null;

  const subjectOfflineUpdate = (updates: PresenceUpdate[], userId: string) =>
    updates.find((update) => update.userId === userId && update.status === 'offline') ?? null;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    presence = app.get(PresenceService);
    redis = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: Number(process.env.REDIS_PORT) || 6379,
    });
    await app.listen(0);
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    for (const socket of openSockets) {
      socket.disconnect();
    }
    // Let the server-side disconnect handlers finish before the service's Redis
    // connection is torn down by `app.close()` (avoids a shutdown race).
    try {
      await waitFor(async () => ((await redis.scard('online_users')) === 0 ? true : null), 3000);
    } catch {
      /* best-effort teardown */
    }
    await app.close();
    redis.disconnect();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
    await flushPresenceKeys();
  });

  afterEach(async () => {
    for (const socket of openSockets) {
      socket.disconnect();
    }
    openSockets.length = 0;
    try {
      await waitFor(async () => ((await redis.scard('online_users')) === 0 ? true : null), 2000);
    } catch {
      /* best-effort teardown */
    }
  });

  it('Test 1: connect sets isOnline true and emits presence:update online', async () => {
    const observer = await connectObserver();
    const subject = await seedUser(prisma);

    const subjectSocket = connect(mintToken({ sub: subject.id, email: subject.email }));
    await onceEvent(subjectSocket, 'connect');

    const update = await waitFor(() => subjectOnlineUpdate(observer.updates, subject.id));
    expect(update).toEqual({ userId: subject.id, status: 'online' });
    await waitFor(async () => ((await isOnlineInDb(subject.id)) === true ? true : null));
  });

  it('Test 2: repeated heartbeat renews the lease with no extra write or broadcast', async () => {
    const observer = await connectObserver();
    const subject = await seedUser(prisma);
    const token = mintToken({ sub: subject.id, email: subject.email });

    const markSpy = jest.spyOn(presence, 'markDbOnline');
    try {
      const subjectSocket = connect(token);
      await onceEvent(subjectSocket, 'connect');
      await waitFor(() => subjectOnlineUpdate(observer.updates, subject.id));
      // Connect performed exactly one projection write-call.
      await waitFor(() => (markSpy.mock.calls.length === 1 ? true : null));
      const afterConnect = markSpy.mock.calls.length;

      subjectSocket.emit('presence:heartbeat');
      await waitFor(async () =>
        (await redis.smembers(`presence_managed:${subject.id}`)).includes(subjectSocket.id)
          ? true
          : null,
      );
      const afterFirstBeat = markSpy.mock.calls.length;
      expect(afterFirstBeat).toBe(afterConnect + 1);
      expect(await redis.exists(`presence:${subject.id}`)).toBe(1);

      subjectSocket.emit('presence:heartbeat');
      await new Promise((resolve) => setTimeout(resolve, 400));

      // A repeat heartbeat neither writes the projection nor re-broadcasts.
      expect(markSpy.mock.calls.length).toBe(afterFirstBeat);
      expect(
        observer.updates.filter((u) => u.userId === subject.id && u.status === 'online'),
      ).toHaveLength(1);
      expect(await isOnlineInDb(subject.id)).toBe(true);
      // The lease is renewed (still present) on the repeat beat.
      expect(await redis.exists(`presence:${subject.id}`)).toBe(1);
    } finally {
      markSpy.mockRestore();
    }
  });

  it('Test 3: disconnect flips isOnline false, emits offline, and clears the lease + managed set', async () => {
    const observer = await connectObserver();
    const subject = await seedUser(prisma);

    const subjectSocket = connect(mintToken({ sub: subject.id, email: subject.email }));
    await onceEvent(subjectSocket, 'connect');
    await waitFor(async () => ((await isOnlineInDb(subject.id)) === true ? true : null));

    subjectSocket.emit('presence:heartbeat');
    await waitFor(async () =>
      (await redis.smembers(`presence_managed:${subject.id}`)).includes(subjectSocket.id)
        ? true
        : null,
    );

    subjectSocket.disconnect();

    const offline = await waitFor(() => subjectOfflineUpdate(observer.updates, subject.id));
    expect(offline).toEqual({ userId: subject.id, status: 'offline' });

    const row = await waitFor(async () => {
      const user = await prisma.user.findUnique({ where: { id: subject.id } });
      return user && user.isOnline === false ? user : null;
    });
    expect(row.lastActiveAt).not.toBeNull();
    await waitFor(async () => ((await redis.exists(`presence:${subject.id}`)) === 0 ? true : null));
    expect(await redis.exists(`presence_managed:${subject.id}`)).toBe(0);
  });

  it('Test 4: a lapsed lease is reconciled by sweepExpired() and returns the dead id', async () => {
    const subject = await seedUser(prisma);

    const subjectSocket = connect(mintToken({ sub: subject.id, email: subject.email }));
    await onceEvent(subjectSocket, 'connect');
    subjectSocket.emit('presence:heartbeat');
    await waitFor(async () => ((await redis.exists(`presence:${subject.id}`)) === 1 ? true : null));

    // Simulate the TTL lapse without waiting for the real 180s.
    await redis.del(`presence:${subject.id}`);
    const dead = await presence.sweepExpired();
    expect(dead).toContain(subject.id);

    await waitFor(async () => ((await isOnlineInDb(subject.id)) === false ? true : null));
    expect(await redis.exists(`presence:${subject.id}`)).toBe(0);
  });

  it('Test 5: a connected socket that never heartbeats is not demoted (backward compatible)', async () => {
    const subject = await seedUser(prisma);

    const subjectSocket = connect(mintToken({ sub: subject.id, email: subject.email }));
    await onceEvent(subjectSocket, 'connect');
    await waitFor(async () => ((await isOnlineInDb(subject.id)) === true ? true : null));

    const dead = await presence.sweepExpired();
    expect(dead).not.toContain(subject.id);
    expect(await isOnlineInDb(subject.id)).toBe(true);
  });

  it('Test 6: a live non-heartbeating socket prevents managed-lease demotion', async () => {
    const subject = await seedUser(prisma);
    const token = mintToken({ sub: subject.id, email: subject.email });

    // Socket A heartbeats (managed).
    const socketA = connect(token);
    await onceEvent(socketA, 'connect');
    socketA.emit('presence:heartbeat');
    await waitFor(async () =>
      (await redis.smembers(`presence_managed:${subject.id}`)).includes(socketA.id) ? true : null,
    );

    // Socket B connects but never heartbeats (not managed).
    const socketB = connect(token);
    await onceEvent(socketB, 'connect');
    await waitFor(async () => ((await isOnlineInDb(subject.id)) === true ? true : null));

    // Lapse the user-level lease: B is a live non-managed socket, so no demotion.
    await redis.del(`presence:${subject.id}`);
    const dead = await presence.sweepExpired();
    expect(dead).not.toContain(subject.id);
    expect(await isOnlineInDb(subject.id)).toBe(true);

    // Partial disconnect: dropping the managed socket keeps the user online
    // because B is still live, and removes A from the managed set.
    socketA.disconnect();
    await waitFor(async () =>
      (await redis.smembers(`presence_managed:${subject.id}`)).includes(socketA.id) ? null : true,
    );
    expect(await isOnlineInDb(subject.id)).toBe(true);
  });
});
