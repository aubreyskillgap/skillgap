import { INestApplication } from '@nestjs/common';
import { io as ioc, Socket as ClientSocket } from 'socket.io-client';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { EventsGateway } from '../src/modules/events/events.gateway';
import { describeDb } from './helpers/describe-db';

// Booting the full AppModule + real Redis-backed presence is slow on this
// checkout; give the suite headroom (per-test default stays bounded).
jest.setTimeout(60_000);

/**
 * SEC-02 socket room authorization (e2e) — real socket + real Postgres.
 *
 * `handleJoin` derives identity from the authenticated socket JWT only and
 * authorizes every room against DB membership. A refused join is an ack return
 * (`{ joined: false }`) and the socket stays connected (D-08/D-09).
 */
describeDb('Chat gateway room authorization (e2e) — SEC-02', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let gateway: EventsGateway;
  let baseUrl: string;

  const openSockets: ClientSocket[] = [];

  const connect = (token: string, ns = 'chat'): ClientSocket => {
    const socket = ioc(`${baseUrl}/${ns}`, {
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

  const emitJoin = (socket: ClientSocket, payload: object): Promise<any> =>
    new Promise((resolve) => {
      socket.emit('join', payload, (response: any) => resolve(response));
    });

  const seedConversation = async (userIds: string[]) => {
    const pairKey = [...userIds].sort().join(':');
    return prisma.conversation.create({
      data: {
        pairKey,
        participants: { create: userIds.map((userId) => ({ userId })) },
      },
    });
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    gateway = app.get(EventsGateway);
    await app.listen(0);
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    for (const socket of openSockets) socket.disconnect();
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  afterEach(() => {
    for (const socket of openSockets) socket.disconnect();
    openSockets.length = 0;
  });

  it('allows a participant to join conversation:<id> and receive a room broadcast', async () => {
    const a = await seedUser(prisma);
    const b = await seedUser(prisma);
    const conversation = await seedConversation([a.id, b.id]);

    const socketA = connect(mintToken({ sub: a.id, email: a.email }));
    await onceEvent(socketA, 'connect');

    const ack = await emitJoin(socketA, { conversationId: conversation.id });
    expect(ack).toEqual({ joined: true });

    const messagePromise = onceEvent(socketA, 'chat:message');
    gateway.emitToConversation(conversation.id, 'chat:message', { id: 'm1' });
    expect(await messagePromise).toEqual({ id: 'm1' });
  });

  it('refuses a non-participant and keeps the socket connected', async () => {
    const a = await seedUser(prisma);
    const b = await seedUser(prisma);
    const stranger = await seedUser(prisma);
    const conversation = await seedConversation([a.id, b.id]);

    const socket = connect(mintToken({ sub: stranger.id, email: stranger.email }));
    await onceEvent(socket, 'connect');

    const ack = await emitJoin(socket, { conversationId: conversation.id });
    expect(ack).toEqual({ joined: false, error: 'Forbidden' });

    // Still connected: an emit to the user's personal room is received.
    expect(socket.connected).toBe(true);
    const ping = onceEvent(socket, 'ping:test');
    gateway.emitToUser(stranger.id, 'ping:test', { ok: true });
    expect(await ping).toEqual({ ok: true });
  });
});
