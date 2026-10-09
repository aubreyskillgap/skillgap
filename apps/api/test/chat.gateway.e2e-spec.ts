import { INestApplication } from '@nestjs/common';
import { io as ioc, Socket as ClientSocket } from 'socket.io-client';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken, seedUser } from './helpers/db';
import { seedPlayer, seedActiveContest } from './helpers/contest-fixtures';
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
 * authorizes every room (`conversation:`/`contest:`/`dispute:`) against DB
 * membership. A refused join is an ack return (`{ joined: false }`) and the
 * socket stays connected (D-08/D-09). Shipped producers use the `/contests` and
 * `/disputes` namespaces (useContestChat/useVoting/useDisputeChat) and `/chat`
 * for private conversations.
 */
describeDb('Chat gateway room authorization (e2e) — SEC-02', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let gateway: EventsGateway;
  let baseUrl: string;

  const openSockets: ClientSocket[] = [];

  const connect = (token: string, ns: string): ClientSocket => {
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

  const joinAs = async (
    user: { id: string; email: string },
    ns: string,
    payload: object,
  ) => {
    const socket = connect(mintToken({ sub: user.id, email: user.email }), ns);
    await onceEvent(socket, 'connect');
    const ack = await emitJoin(socket, payload);
    return { socket, ack };
  };

  const seedWithRole = async (roleName: string) => {
    const user = await seedUser(prisma);
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName },
    });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      update: {},
      create: { userId: user.id, roleId: role.id },
    });
    return user;
  };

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

    const socketA = connect(mintToken({ sub: a.id, email: a.email }), 'chat');
    await onceEvent(socketA, 'connect');

    expect(await emitJoin(socketA, { conversationId: conversation.id })).toEqual({
      joined: true,
    });

    const messagePromise = onceEvent(socketA, 'chat:message');
    gateway.emitToConversation(conversation.id, 'chat:message', { id: 'm1' });
    expect(await messagePromise).toEqual({ id: 'm1' });
  });

  it('refuses a non-participant on conversation:<id> and keeps the socket connected', async () => {
    const a = await seedUser(prisma);
    const b = await seedUser(prisma);
    const stranger = await seedUser(prisma);
    const conversation = await seedConversation([a.id, b.id]);

    const socket = connect(mintToken({ sub: stranger.id, email: stranger.email }), 'chat');
    await onceEvent(socket, 'connect');

    expect(await emitJoin(socket, { conversationId: conversation.id })).toEqual({
      joined: false,
      error: 'Forbidden',
    });

    expect(socket.connected).toBe(true);
    const ping = onceEvent(socket, 'ping:test');
    gateway.emitToUser(stranger.id, 'ping:test', { ok: true });
    expect(await ping).toEqual({ ok: true });
  });

  it('authorizes contest:<id> for host/accepted/referee/admin/super-admin and refuses a stranger', async () => {
    const host = await seedPlayer(prisma);
    const opponent = await seedPlayer(prisma);
    const referee = await seedPlayer(prisma);
    const admin = await seedWithRole('admin');
    const superAdmin = await seedWithRole('super admin');
    const stranger = await seedPlayer(prisma);

    const contest = await seedActiveContest(prisma, {
      hostId: host.id,
      opponentId: opponent.id,
      stake: 100,
    });
    await prisma.contest.update({
      where: { id: contest.id },
      data: { refereeId: referee.id },
    });

    for (const allowed of [host, opponent, referee, admin, superAdmin]) {
      const { ack } = await joinAs(allowed, 'contests', { contestId: contest.id });
      expect(ack).toEqual({ joined: true });
    }

    const { ack: refused } = await joinAs(stranger, 'contests', {
      contestId: contest.id,
    });
    expect(refused).toEqual({ joined: false, error: 'Forbidden' });
  });

  it('authorizes dispute:<id> for host/opponent/referee and refuses a stranger', async () => {
    const host = await seedPlayer(prisma);
    const opponent = await seedPlayer(prisma);
    const referee = await seedPlayer(prisma);
    const stranger = await seedPlayer(prisma);

    const contest = await seedActiveContest(prisma, {
      hostId: host.id,
      opponentId: opponent.id,
      stake: 100,
    });
    await prisma.contest.update({
      where: { id: contest.id },
      data: { refereeId: referee.id },
    });
    const dispute = await prisma.dispute.create({
      data: {
        contestId: contest.id,
        hostId: host.id,
        opponentId: opponent.id,
        game: 'Test game',
        stake: 100,
      },
    });

    for (const allowed of [host, opponent, referee]) {
      const { ack } = await joinAs(allowed, 'disputes', { disputeId: dispute.id });
      expect(ack).toEqual({ joined: true });
    }

    const { ack: refused } = await joinAs(stranger, 'disputes', {
      disputeId: dispute.id,
    });
    expect(refused).toEqual({ joined: false, error: 'Forbidden' });
  });

  it('refuses an admin on conversation:<id> even though allowed on contest:<id>', async () => {
    const a = await seedUser(prisma);
    const b = await seedUser(prisma);
    const conversation = await seedConversation([a.id, b.id]);
    const admin = await seedWithRole('admin');
    const host = await seedPlayer(prisma);
    const opponent = await seedPlayer(prisma);
    const contest = await seedActiveContest(prisma, {
      hostId: host.id,
      opponentId: opponent.id,
      stake: 100,
    });

    const { ack: contestAck } = await joinAs(admin, 'contests', {
      contestId: contest.id,
    });
    expect(contestAck).toEqual({ joined: true });

    const { ack: convAck } = await joinAs(admin, 'chat', {
      conversationId: conversation.id,
    });
    expect(convAck).toEqual({ joined: false, error: 'Forbidden' });
  });

  it('keeps the socket connected after a refusal and allows a later authorized join', async () => {
    const host = await seedPlayer(prisma);
    const opponent = await seedPlayer(prisma);
    const a = await seedUser(prisma);
    const b = await seedUser(prisma);
    const conversation = await seedConversation([a.id, b.id]);
    const contest = await seedActiveContest(prisma, {
      hostId: host.id,
      opponentId: opponent.id,
      stake: 100,
    });

    const socket = connect(mintToken({ sub: host.id, email: host.email }), 'contests');
    await onceEvent(socket, 'connect');

    // Host is not a conversation participant -> refused, but the socket lives.
    expect(await emitJoin(socket, { conversationId: conversation.id })).toEqual({
      joined: false,
      error: 'Forbidden',
    });
    expect(socket.connected).toBe(true);

    // Same socket then authorizes on the contest room.
    expect(await emitJoin(socket, { contestId: contest.id })).toEqual({
      joined: true,
    });
  });

  it('refuses a spectator on contest:<id> and dispute:<id> and stays connected', async () => {
    const host = await seedPlayer(prisma);
    const opponent = await seedPlayer(prisma);
    const spectator = await seedPlayer(prisma);
    const contest = await seedActiveContest(prisma, {
      hostId: host.id,
      opponentId: opponent.id,
      stake: 100,
    });
    const dispute = await prisma.dispute.create({
      data: {
        contestId: contest.id,
        hostId: host.id,
        opponentId: opponent.id,
        game: 'Test game',
        stake: 100,
      },
    });

    const { socket: contestSocket, ack: contestAck } = await joinAs(
      spectator,
      'contests',
      { contestId: contest.id },
    );
    expect(contestAck).toEqual({ joined: false, error: 'Forbidden' });
    expect(contestSocket.connected).toBe(true);

    const { ack: disputeAck } = await joinAs(spectator, 'disputes', {
      disputeId: dispute.id,
    });
    expect(disputeAck).toEqual({ joined: false, error: 'Forbidden' });
  });

  it('lets a pending team captain join contest:<id> and receive vote:cast (shipped voting consumer)', async () => {
    const host = await seedUser(prisma);
    const pendingCaptain = await seedPlayer(prisma);
    const acceptedCaptain = await seedPlayer(prisma);

    const contest = await prisma.contest.create({
      data: { hostId: host.id, stake: 100, isTeamBased: true, state: 'voting' },
    });
    const teamA = await prisma.contestTeam.create({
      data: {
        contestId: contest.id,
        teamName: 'A',
        teamIndex: 0,
        captainId: pendingCaptain.id,
      },
    });
    await prisma.contestParticipant.create({
      data: {
        contestId: contest.id,
        userId: pendingCaptain.id,
        status: 'pending',
        teamId: teamA.id,
      },
    });
    const teamB = await prisma.contestTeam.create({
      data: {
        contestId: contest.id,
        teamName: 'B',
        teamIndex: 1,
        captainId: acceptedCaptain.id,
      },
    });
    await prisma.contestParticipant.create({
      data: {
        contestId: contest.id,
        userId: acceptedCaptain.id,
        status: 'accepted',
        teamId: teamB.id,
      },
    });

    // Pending captain (mirrors useVoting.ts `join { contestId }`).
    const pending = connect(
      mintToken({ sub: pendingCaptain.id, email: pendingCaptain.email }),
      'contests',
    );
    await onceEvent(pending, 'connect');
    expect(await emitJoin(pending, { contestId: contest.id })).toEqual({
      joined: true,
    });

    const votePromise = onceEvent(pending, 'vote:cast');
    gateway.emitToContest(contest.id, 'vote:cast', {
      contestId: contest.id,
      voterId: pendingCaptain.id,
    });
    expect(await votePromise).toEqual({
      contestId: contest.id,
      voterId: pendingCaptain.id,
    });

    // Accepted captain also joins.
    const accepted = connect(
      mintToken({ sub: acceptedCaptain.id, email: acceptedCaptain.email }),
      'contests',
    );
    await onceEvent(accepted, 'connect');
    expect(await emitJoin(accepted, { contestId: contest.id })).toEqual({
      joined: true,
    });
  });
});
