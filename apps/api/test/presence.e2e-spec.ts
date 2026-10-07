import { INestApplication } from '@nestjs/common';
import { io as ioc, Socket as ClientSocket } from 'socket.io-client';
import Redis from 'ioredis';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { PresenceService } from '../src/modules/events/presence.service';
import { describeDb } from './helpers/describe-db';

/**
 * USERS-02 presence heartbeat/TTL (e2e) — real Redis + real Postgres.
 *
 * Connect is the primary online signal (a connected client is online even if it
 * never heartbeats — already-shipped builds must not regress). A heartbeat opens
 * a user-level TTL lease and marks the socket heartbeat-managed; a lapsed lease
 * is reconciled back offline by `sweepExpired()`.
 */
describeDb('Presence heartbeat/TTL (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let presence: PresenceService;
  let redis: Redis;
  let baseUrl: string;

  const openSockets: ClientSocket[] = [];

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

  it('heartbeat refreshes a TTL lease and the sweeper flips a lapsed session offline', async () => {
    const observer = await seedUser(prisma);
    const subject = await seedUser(prisma);
    const observerToken = mintToken({ sub: observer.id, email: observer.email });
    const subjectToken = mintToken({ sub: subject.id, email: subject.email });

    // Observer joins the presence room FIRST and awaits the subscribe ack so the
    // room join is committed before the subject connects (the connect-time
    // broadcast precedes any client-triggered subscribe).
    const observerSocket = connect(observerToken);
    await onceEvent(observerSocket, 'connect');
    const ack = await emitAck<{ subscribed: boolean }>(observerSocket, 'presence:subscribe');
    expect(ack).toEqual({ subscribed: true });

    // Buffer every update the observer receives; the observer may also observe
    // its own (late) connect-time broadcast, so match the subject deterministically.
    const observerUpdates: Array<{ userId: string; status: string }> = [];
    observerSocket.on('presence:update', (update: { userId: string; status: string }) => {
      observerUpdates.push(update);
    });

    // Subject connects: connect is the primary online signal.
    const subjectSocket = connect(subjectToken);
    await onceEvent(subjectSocket, 'connect');

    const update = await waitFor(() =>
      observerUpdates.find((u) => u.userId === subject.id) ?? null,
    );
    expect(update).toEqual({ userId: subject.id, status: 'online' });
    await waitFor(async () => ((await isOnlineInDb(subject.id)) === true ? true : null));

    // Subject heartbeats: the lease opens and the socket is heartbeat-managed.
    subjectSocket.emit('presence:heartbeat');
    await waitFor(async () =>
      (await redis.smembers(`presence_managed:${subject.id}`)).includes(subjectSocket.id)
        ? true
        : null,
    );
    expect(await redis.exists(`presence:${subject.id}`)).toBe(1);

    // Simulate a TTL lapse: drop the lease and reconcile with the sweeper.
    await redis.del(`presence:${subject.id}`);
    const dead = await presence.sweepExpired();
    expect(dead).toContain(subject.id);

    await waitFor(async () => ((await isOnlineInDb(subject.id)) === false ? true : null));
    expect(await redis.exists(`presence:${subject.id}`)).toBe(0);

    subjectSocket.disconnect();
    observerSocket.disconnect();
  });
});
