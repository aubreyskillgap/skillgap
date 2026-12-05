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
 * Send path + keyset history + conversation list (block/hide/ghost exclusion),
 * read/delete-for-me, IDOR, and the read-only peer lookup.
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

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  const postConversation = (token: string, userId: string) =>
    request(app.getHttpServer())
      .post('/api/v1/chat/conversations')
      .set(auth(token))
      .send({ userId });

  const postMessage = (
    token: string,
    conversationId: string,
    body: string,
    clientId?: string,
  ) =>
    request(app.getHttpServer())
      .post(`/api/v1/chat/conversations/${conversationId}/messages`)
      .set(auth(token))
      .send({ body, ...(clientId ? { clientId } : {}) });

  const getConversations = (token: string, query = '') =>
    request(app.getHttpServer())
      .get(`/api/v1/chat/conversations${query}`)
      .set(auth(token));

  const getHistory = (token: string, conversationId: string, query = '') =>
    request(app.getHttpServer())
      .get(`/api/v1/chat/conversations/${conversationId}/messages${query}`)
      .set(auth(token));

  const getByPeer = (token: string, userId: string) =>
    request(app.getHttpServer())
      .get(`/api/v1/chat/conversations/by-user/${userId}`)
      .set(auth(token));

  const seedThread = async (
    a: string,
    b: string,
    opts: { body?: string | null; lastMessageAt?: Date; hiddenForA?: boolean } = {},
  ) => {
    const { body = 'hi', lastMessageAt, hiddenForA = false } = opts;
    const pairKey = [a, b].sort().join(':');
    return prisma.conversation.create({
      data: {
        pairKey,
        ...(lastMessageAt ? { lastMessageAt } : {}),
        participants: {
          create: [
            {
              userId: a,
              hiddenAt: hiddenForA ? new Date() : null,
              unreadCount: 0,
            },
            { userId: b, unreadCount: 0 },
          ],
        },
        ...(body ? { messages: { create: [{ senderId: a, body }] } } : {}),
      },
    });
  };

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

    const create = await postConversation(token, b.id);
    expect(create.status).toBe(201);
    const conversationId = create.body.data.id as string;
    expect(conversationId).toBeTruthy();
    expect(create.body.data.counterparty.id).toBe(b.id);

    const socket = connect(token);
    await onceEvent(socket, 'connect');
    expect(await emitJoin(socket, { conversationId })).toEqual({ joined: true });

    const broadcast = onceEvent(socket, 'chat:message');
    const send = await postMessage(token, conversationId, 'hello there');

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

  it('accepts the mobile outbox non-UUID clientId and dedups a repeated send', async () => {
    const a = await seedUser(prisma);
    const b = await seedUser(prisma);
    const token = mintToken({ sub: a.id, email: a.email });

    const create = await postConversation(token, b.id);
    const conversationId = create.body.data.id as string;

    const clientId = `temp-${Date.now()}-ab12cd`;
    const first = await postMessage(token, conversationId, 'dedupe me', clientId);
    expect(first.status).toBe(201);

    const second = await postMessage(token, conversationId, 'dedupe me', clientId);
    expect(second.status).toBeLessThan(400);
    expect(second.body.data.id).toBe(first.body.data.id);

    const count = await prisma.privateMessage.count({
      where: { conversationId, clientId },
    });
    expect(count).toBe(1);
  });

  it('find-or-create is idempotent (same thread on repeat) and normalizes the pair', async () => {
    const a = await seedUser(prisma);
    const b = await seedUser(prisma);
    const token = mintToken({ sub: a.id, email: a.email });

    const first = await postConversation(token, b.id);
    const second = await postConversation(token, b.id);
    expect(second.body.data.id).toBe(first.body.data.id);

    // Reversed pair from b resolves the SAME thread (normalized pairKey).
    const tokenB = mintToken({ sub: b.id, email: b.email });
    const fromB = await postConversation(tokenB, a.id);
    expect(fromB.body.data.id).toBe(first.body.data.id);
  });

  it('pages message history with a keyset cursor (no repeats/drops; malformed -> 400)', async () => {
    const a = await seedUser(prisma);
    const b = await seedUser(prisma);
    const token = mintToken({ sub: a.id, email: a.email });
    const conversation = await seedThread(a.id, b.id, { body: null });

    const base = Date.now() - 100_000;
    const seeded: string[] = [];
    for (let i = 0; i < 5; i++) {
      const msg = await prisma.privateMessage.create({
        data: {
          conversationId: conversation.id,
          senderId: a.id,
          body: `m${i}`,
          createdAt: new Date(base + i * 1000),
        },
      });
      seeded.push(msg.id);
    }

    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    let meta: { nextCursor: string | null; hasNextPage: boolean } | null = null;
    do {
      const query = cursor
        ? `?limit=2&cursor=${encodeURIComponent(cursor)}`
        : '?limit=2';
      const res = await getHistory(token, conversation.id, query);
      expect(res.status).toBe(200);
      seen.push(
        ...(res.body.data.data as Array<{ id: string }>).map((m) => m.id),
      );
      meta = res.body.data.meta as {
        nextCursor: string | null;
        hasNextPage: boolean;
      };
      cursor = meta.nextCursor;
      pages++;
    } while (cursor && pages < 10);

    expect(pages).toBeLessThan(10);
    expect(new Set(seen).size).toBe(seen.length);
    expect(new Set(seen)).toEqual(new Set(seeded));
    expect(meta!.nextCursor).toBeNull();
    expect(meta!.hasNextPage).toBe(false);

    const bad = await getHistory(token, conversation.id, '?cursor=!!!bad!!!');
    expect(bad.status).toBe(400);
  });

  it('lists conversations excluding blocked, hidden and message-less threads with keyset paging', async () => {
    const a = await seedUser(prisma);
    const visible = await seedUser(prisma);
    const blocked = await seedUser(prisma);
    const hidden = await seedUser(prisma);
    const ghost = await seedUser(prisma);
    const token = mintToken({ sub: a.id, email: a.email });

    const t1 = await seedThread(a.id, visible.id, {
      lastMessageAt: new Date(Date.now() - 1000),
    });
    const blockedThread = await seedThread(a.id, blocked.id, {
      lastMessageAt: new Date(Date.now() - 500),
    });
    const hiddenThread = await seedThread(a.id, hidden.id, {
      lastMessageAt: new Date(),
      hiddenForA: true,
    });
    const ghostThread = await seedThread(a.id, ghost.id, {
      body: null,
      lastMessageAt: new Date(),
    });

    await prisma.userBlock.create({
      data: { blockerId: a.id, blockedId: blocked.id },
    });

    const res = await getConversations(token);
    expect(res.status).toBe(200);

    const ids = (res.body.data.data as Array<{ id: string }>).map((c) => c.id);
    expect(ids).toContain(t1.id);
    expect(ids).not.toContain(blockedThread.id);
    expect(ids).not.toContain(hiddenThread.id);
    expect(ids).not.toContain(ghostThread.id);
    expect(ids).toHaveLength(1);
    expect(res.body.data.meta).toEqual(
      expect.objectContaining({ hasNextPage: false, nextCursor: null }),
    );

    // Malformed list cursor is a 400.
    const bad = await getConversations(token, '?cursor=!!!bad!!!');
    expect(bad.status).toBe(400);
  });

  it('pages the conversation list with a keyset cursor without repeats or drops', async () => {
    const a = await seedUser(prisma);
    const token = mintToken({ sub: a.id, email: a.email });
    const seeded: string[] = [];
    for (let i = 0; i < 4; i++) {
      const other = await seedUser(prisma);
      const thread = await seedThread(a.id, other.id, {
        lastMessageAt: new Date(Date.now() - i * 1000),
      });
      seeded.push(thread.id);
    }

    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    let meta: { nextCursor: string | null; hasNextPage: boolean } | null = null;
    do {
      const query = cursor
        ? `?limit=2&cursor=${encodeURIComponent(cursor)}`
        : '?limit=2';
      const res = await getConversations(token, query);
      expect(res.status).toBe(200);
      seen.push(...(res.body.data.data as Array<{ id: string }>).map((c) => c.id));
      meta = res.body.data.meta as {
        nextCursor: string | null;
        hasNextPage: boolean;
      };
      cursor = meta.nextCursor;
      pages++;
    } while (cursor && pages < 10);

    expect(pages).toBeLessThan(10);
    expect(new Set(seen).size).toBe(seen.length);
    expect(new Set(seen)).toEqual(new Set(seeded));
    expect(meta!.nextCursor).toBeNull();
  });

  it('markRead zeroes the caller unread and a new message un-hides the thread', async () => {
    const a = await seedUser(prisma);
    const b = await seedUser(prisma);
    const tokenB = mintToken({ sub: b.id, email: b.email });
    const conversation = await seedThread(a.id, b.id, { hiddenForA: false });

    // A sends -> recipient b unread becomes 1.
    await prisma.conversationParticipant.updateMany({
      where: { conversationId: conversation.id, userId: b.id },
      data: { unreadCount: { increment: 1 } },
    });

    const read = await request(app.getHttpServer())
      .patch(`/api/v1/chat/conversations/${conversation.id}/read`)
      .set(auth(tokenB))
      .send({});
    expect(read.status).toBe(200);

    const afterRead = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId: conversation.id,
          userId: b.id,
        },
      },
    });
    expect(afterRead!.unreadCount).toBe(0);

    // B hides the thread, then a new message from A un-hides it for B.
    await request(app.getHttpServer())
      .delete(`/api/v1/chat/conversations/${conversation.id}`)
      .set(auth(tokenB));
    let bMember = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId: conversation.id,
          userId: b.id,
        },
      },
    });
    expect(bMember!.hiddenAt).not.toBeNull();

    const tokenA = mintToken({ sub: a.id, email: a.email });
    const send = await postMessage(tokenA, conversation.id, 'ping');
    expect(send.status).toBe(201);

    bMember = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId: conversation.id,
          userId: b.id,
        },
      },
    });
    expect(bMember!.hiddenAt).toBeNull();
  });

  it('rejects a mutating send from a non-participant (IDOR)', async () => {
    const a = await seedUser(prisma);
    const b = await seedUser(prisma);
    const stranger = await seedUser(prisma);
    const token = mintToken({ sub: stranger.id, email: stranger.email });
    const conversation = await seedThread(a.id, b.id);

    const res = await postMessage(token, conversation.id, 'intruder');
    expect(res.status).toBe(403);
  });

  it('peer lookup resolves an existing thread without creating one, and rejects self', async () => {
    const a = await seedUser(prisma);
    const b = await seedUser(prisma);
    const token = mintToken({ sub: a.id, email: a.email });

    // No thread yet: null, and nothing is created.
    const none = await getByPeer(token, b.id);
    expect(none.status).toBe(200);
    expect(none.body.data).toBeNull();
    expect(await prisma.conversation.count()).toBe(0);

    // After a send, it resolves the thread with the counterparty.
    const create = await postConversation(token, b.id);
    const conversationId = create.body.data.id as string;
    await postMessage(token, conversationId, 'first');

    const found = await getByPeer(token, b.id);
    expect(found.status).toBe(200);
    expect(found.body.data.id).toBe(conversationId);
    expect(found.body.data.counterparty.id).toBe(b.id);

    // Self lookup is a 400.
    const self = await getByPeer(token, a.id);
    expect(self.status).toBe(400);
  });

  it('never surfaces a ghost thread in the list while the peer lookup still recovers it', async () => {
    const a = await seedUser(prisma);
    const b = await seedUser(prisma);
    const token = mintToken({ sub: a.id, email: a.email });

    // Create the thread but send nothing.
    const create = await postConversation(token, b.id);
    const conversationId = create.body.data.id as string;

    const list = await getConversations(token);
    const ids = (list.body.data.data as Array<{ id: string }>).map((c) => c.id);
    expect(ids).not.toContain(conversationId);

    const recovered = await getByPeer(token, b.id);
    expect(recovered.body.data.id).toBe(conversationId);

    // Once a message is sent the thread appears in the list.
    await postMessage(token, conversationId, 'now it exists');
    const afterSend = await getConversations(token);
    const afterIds = (afterSend.body.data.data as Array<{ id: string }>).map(
      (c) => c.id,
    );
    expect(afterIds).toContain(conversationId);
  });
});
