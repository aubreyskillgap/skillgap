import { ConflictException, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken } from './helpers/db';
import { seedContestSettings, seedPlayer, seedActiveContest } from './helpers/contest-fixtures';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { VotingService } from '../src/modules/contests/services/voting.service';
import { describeDb } from './helpers/describe-db';

const STAKE = 1000;
const DUPLICATE_MESSAGE = 'You have already voted';

/**
 * FIX-05 coverage.
 *
 * Test B0 is the deterministic, DB-free BINDING RED: it stubs the duplicate
 * pre-check away (empty `votes` snapshot) and forces `contestVote.create` to
 * reject `P2002`, so it can ONLY pass once `castVote` maps P2002 to a handled
 * `ConflictException`. Before the fix it rejects with the raw Prisma error.
 *
 * Test A is the pre-check fast path (green before and after the fix — NOT the RED).
 * Test B is the real-DB integration proof of the same catch against the
 * `@@unique([contestId, voterId])` race.
 */
describe('VotingService P2002 mapping (deterministic unit — the BINDING RED)', () => {
  it('maps a duplicate-vote P2002 to ConflictException("You have already voted") (Test B0)', async () => {
    const voterId = '00000000-0000-4000-8000-000000000001';
    const p2002 = Object.assign(
      new Error('Unique constraint failed on the fields: (`contestId`,`voterId`)'),
      { code: 'P2002' },
    );

    // A transaction stub whose first write — contestVote.create — trips the DB
    // unique constraint, exactly as a racing duplicate vote does in production.
    const tx = {
      contestVote: { create: jest.fn().mockRejectedValue(p2002) },
    };

    // The duplicate pre-check passes because the snapshot `votes` array is
    // empty; the create is reached deterministically.
    const stubPrisma = {
      contest: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'contest-1',
          settled: false,
          state: 'active',
          isGroup: false,
          isTeamBased: false,
          votes: [],
          participants: [{ userId: voterId, status: 'accepted' }],
          teams: [],
        }),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => unknown) => cb(tx)),
    };

    const service = new VotingService(
      stubPrisma as never,
      {} as never, // NotificationsService
      {} as never, // MailService
      {} as never, // DisputesService
      {} as never, // EventsGateway
      {} as never, // ContestsService
    );

    let caught: unknown;
    try {
      await service.castVote('contest-1', voterId, { selectedWinnerId: voterId });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ConflictException);
    expect((caught as ConflictException).message).toBe(DUPLICATE_MESSAGE);
  });
});

describeDb('Contest voting (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let notificationsService: { create: jest.Mock };
  let mailService: { queueMail: jest.Mock };

  beforeAll(async () => {
    // `castVote` calls `.catch(...)` on the (async) `NotificationsService.create`
    // result, so the stub must return a promise rather than `undefined`.
    notificationsService = { create: jest.fn().mockResolvedValue(undefined) };
    mailService = { queueMail: jest.fn().mockResolvedValue(undefined) };
    app = await createTestApp({ notificationsService, mailService });
    prisma = app.get(PrismaService);
    await seedContestSettings(prisma, app.get(SystemSettingsService), {});
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
    // mockClear (not mockReset) keeps the resolved-promise implementation.
    notificationsService.create.mockClear();
    mailService.queueMail.mockClear();
  });

  const vote = (contestId: string, token: string, selectedWinnerId: string) =>
    request(app.getHttpServer())
      .post(`/api/v1/contests/${contestId}/vote`)
      .set('Authorization', `Bearer ${token}`)
      .send({ selectedWinnerId });

  /**
   * Test A — sequential duplicate via the `contest.votes` pre-check fast path.
   * Green before and after the fix; it is NOT the RED.
   */
  it('a sequential duplicate self-vote returns 409 with exactly one recorded vote (pre-check fast path — Test A)', async () => {
    const host = await seedPlayer(prisma, { balance: 0 });
    const opponent = await seedPlayer(prisma, { balance: 0 });
    const contest = await seedActiveContest(prisma, {
      hostId: host.id,
      opponentId: opponent.id,
      stake: STAKE,
    });
    const token = mintToken({ sub: host.id, email: host.email });

    // Self-vote: selectedWinnerId === voterId, so evaluateVotes RULE 1 does not
    // fire and the contest is not settled by the first vote.
    const first = await vote(contest.id, token, host.id);
    expect(first.status).toBe(201);
    expect(first.body.success).toBe(true);
    expect(first.body.data.action).toBe('vote_recorded');

    const afterFirst = await prisma.contest.findUnique({ where: { id: contest.id } });
    expect(afterFirst!.state).not.toBe('completed');
    expect(afterFirst!.settled).toBe(false);

    const second = await vote(contest.id, token, host.id);
    expect(second.status).toBe(409);
    expect(second.body.message).toBe(DUPLICATE_MESSAGE);

    const count = await prisma.contestVote.count({
      where: { contestId: contest.id, voterId: host.id },
    });
    expect(count).toBe(1);
  });

  /**
   * Test B — concurrent duplicate self-votes. The pre-check is a read-before-write
   * snapshot, so when the requests' reads interleave before either create commits,
   * both reach `contestVote.create`; the second trips the DB unique. Each bounded
   * attempt RE-SEEDS a fresh contest (L-2-02) because once a `ContestVote` row
   * exists the pre-check blocks every further request from reaching the create.
   */
  it('concurrent duplicate self-votes yield exactly one 2xx and handled 409s (integration — Test B)', async () => {
    const host = await seedPlayer(prisma, { balance: 0 });
    const opponent = await seedPlayer(prisma, { balance: 0 });
    const token = mintToken({ sub: host.id, email: host.email });

    const MAX_ATTEMPTS = 5;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      // Fresh contest per attempt: a same-contest retry could never re-trip the
      // constraint once a vote row exists (the pre-check would 409 first).
      const contest = await seedActiveContest(prisma, {
        hostId: host.id,
        opponentId: opponent.id,
        stake: STAKE,
      });

      const responses = await Promise.all([
        vote(contest.id, token, host.id),
        vote(contest.id, token, host.id),
      ]);

      const successes = responses.filter((r) => r.status >= 200 && r.status < 300);
      const conflicts = responses.filter((r) => r.status === 409);

      expect(successes).toHaveLength(1);
      expect(conflicts).toHaveLength(responses.length - 1);
      for (const conflict of conflicts) {
        expect(conflict.body.message).toBe(DUPLICATE_MESSAGE);
      }

      const count = await prisma.contestVote.count({
        where: { contestId: contest.id, voterId: host.id },
      });
      expect(count).toBe(1);

      const after = await prisma.contest.findUnique({ where: { id: contest.id } });
      expect(after!.settled).toBe(false);
      expect(after!.state).toBe('voting');
    }
  });

  /**
   * Test C — the losing duplicate request has no side effects. The failed
   * `contestVote.create` is the first statement in the vote transaction, so the
   * losing transaction rolls back entirely: no dispute, no independent state
   * flip, no payout. The winning self-vote never settles (RULE 1 does not fire),
   * so no `settle_<id>` transaction row may exist.
   */
  it('the losing duplicate request has no side effects (dispute/state/payout — Test C)', async () => {
    const host = await seedPlayer(prisma, { balance: 0 });
    const opponent = await seedPlayer(prisma, { balance: 0 });
    const token = mintToken({ sub: host.id, email: host.email });

    const MAX_ATTEMPTS = 5;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const contest = await seedActiveContest(prisma, {
        hostId: host.id,
        opponentId: opponent.id,
        stake: STAKE,
      });

      const responses = await Promise.all([
        vote(contest.id, token, host.id),
        vote(contest.id, token, host.id),
      ]);

      // No request may surface an unhandled 500 — every response is one 2xx and
      // one handled 409.
      for (const response of responses) {
        expect([201, 409]).toContain(response.status);
      }
      expect(responses.filter((r) => r.status >= 200 && r.status < 300)).toHaveLength(1);
      expect(responses.filter((r) => r.status === 409)).toHaveLength(1);

      const after = await prisma.contest.findUnique({ where: { id: contest.id } });
      expect(after!.settled).toBe(false);
      expect(after!.state).toBe('voting');
      // Set by the winning request only; the loser rolled its transaction back.
      expect(after!.votingStartedAt).not.toBeNull();

      // No dispute was created for this pair by the loser.
      const disputes = await prisma.dispute.count({ where: { contestId: contest.id } });
      expect(disputes).toBe(0);

      // A self-vote does not settle, so the loser produced no settlement payout.
      const settleRows = await prisma.transaction.count({
        where: { reference: `settle_${contest.id}` },
      });
      expect(settleRows).toBe(0);
    }
  });
});
