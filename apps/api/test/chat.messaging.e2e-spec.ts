import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { io as ioc, Socket as ClientSocket } from 'socket.io-client';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { PrismaService } from '../src/prisma/prisma.service';
import { describeDb } from './helpers/describe-db';

jest.setTimeout(60_000);

/**
 * Private-chat messaging (e2e) — CHAT-03/CHAT-04.
 *
 * Exercises the send path end-to-end: find-or-create -> server-authoritative
 * send (persist + broadcast) with the response envelope unwrapped.
 */
describeDb('Chat messaging (e2e) — CHAT-04', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let baseUrl: string;

  const openSockets: ClientSocket[] = [];

  const connect = (token: string): ClientSocket => {
    const socket = ioc(`${baseUrl}/chat`, {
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

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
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

  it('find-or-creates a thread, sends a message, and broadcasts it to the room', async () => {
    const a = await seedUser(prisma);
    const b = await seedUser(prisma);
    const token = mintToken({ sub: a.id, email: a.email });

    const create = await request(app.getHttpServer())
      .post('/api/v1/chat/conversations')
      .set('Authorization', `Bearer ${token}`)
      .send({ userId: b.id });
    expect(create.status).toBe(201);
    const conversationId = create.body.data.id as string;
    expect(conversationId).toBeTruthy();
    expect(create.body.data.counterparty.id).toBe(b.id);

    const socket = connect(token);
    await onceEvent(socket, 'connect');
    expect(await emitJoin(socket, { conversationId })).toEqual({ joined: true });

    const broadcast = onceEvent(socket, 'chat:message');
    const send = await request(app.getHttpServer())
      .post(`/api/v1/chat/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${token}`)
      .send({ body: 'hello there' });

    expect(send.status).toBe(201);
    expect(send.body.data).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        body: 'hello there',
        sender: expect.objectContaining({ id: a.id }),
      }),
    );

    expect(await broadcast).toEqual(
      expect.objectContaining({ body: 'hello there' }),
    );
  });
});
