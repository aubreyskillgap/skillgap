import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken } from './helpers/db';
import { seedContestSettings, seedPlayer, seedActiveContest } from './helpers/contest-fixtures';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { formatCurrency } from '../src/common/utils/currency';
import { describeDb } from './helpers/describe-db';

const STAKE = 1000;
// Deliberately NOT 3%: the old hardcoded `* 0.97` estimate equals a 3% payout,
// so a 5% rate is what makes the actual-payout receipt test discriminate.
const PLATFORM_COMMISSION_PERCENT = 5;

/**
 * FIX-03 + FIX-04 integration coverage: manual settlement, concurrent once-only
 * settlement, the fast-path 409, the actual-payout receipt, settle-result
 * accepted-only serialization, and post-commit side-effect containment.
 */
describeDb('Contest settlement (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let notificationsService: { create: jest.Mock };
  let mailService: { queueMail: jest.Mock };

  beforeAll(async () => {
    notificationsService = { create: jest.fn() };
    mailService = { queueMail: jest.fn() };
    app = await createTestApp({ notificationsService, mailService });
    prisma = app.get(PrismaService);
    // Deterministic commissions: 5% platform, no referee portion, so the
    // expected winner payout is exactly escrowTotal minus 5%.
    await seedContestSettings(prisma, app.get(SystemSettingsService), {
      platformCommission: PLATFORM_COMMISSION_PERCENT,
      platformCommissionType: 'percentage',
      refereeCommission: 0,
      refereeCommissionType: 'percentage',
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
    notificationsService.create.mockReset();
    mailService.queueMail.mockReset();
  });

  const settle = (contestId: string, token: string, winnerId: string) =>
    request(app.getHttpServer())
      .post(`/api/v1/contests/${contestId}/settle`)
      .set('Authorization', `Bearer ${token}`)
      .send({ winnerId });

  const expectedWinnerPayout = (escrowTotal: number) =>
    escrowTotal - escrowTotal * (PLATFORM_COMMISSION_PERCENT / 100);

  it('manual settlement credits the winner without crashing (FIX-03)', async () => {
    const host = await seedPlayer(prisma, { balance: 0 });
    const opponent = await seedPlayer(prisma, { balance: 0 });
    const contest = await seedActiveContest(prisma, {
      hostId: host.id,
      opponentId: opponent.id,
      stake: STAKE,
    });
    const token = mintToken({ sub: host.id, email: host.email });

    const res = await settle(contest.id, token, host.id);

    expect(res.status).toBe(201);

    const winner = await prisma.user.findUnique({ where: { id: host.id } });
    expect(winner!.balance).toBeCloseTo(expectedWinnerPayout(STAKE * 2), 5);
    expect(winner!.wins).toBe(1);

    const settled = await prisma.contest.findUnique({ where: { id: contest.id } });
    expect(settled!.settled).toBe(true);
    expect(settled!.state).toBe('completed');
    expect(settled!.escrowTotal).toBeCloseTo(0, 5);
  });

  it('concurrent settlements pay exactly once (FIX-04)', async () => {
    const host = await seedPlayer(prisma, { balance: 0 });
    const opponent = await seedPlayer(prisma, { balance: 0 });
    const contest = await seedActiveContest(prisma, {
      hostId: host.id,
      opponentId: opponent.id,
      stake: STAKE,
    });
    const token = mintToken({ sub: host.id, email: host.email });

    const attempts = 8;
    const responses = await Promise.all(
      Array.from({ length: attempts }, () => settle(contest.id, token, host.id)),
    );

    const successes = responses.filter((r) => r.status >= 200 && r.status < 300);
    const conflicts = responses.filter((r) => r.status === 409);
    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(attempts - 1);

    const winner = await prisma.user.findUnique({ where: { id: host.id } });
    expect(winner!.balance).toBeCloseTo(expectedWinnerPayout(STAKE * 2), 5);

    const settleRows = await prisma.transaction.count({
      where: { reference: `settle_${contest.id}` },
    });
    expect(settleRows).toBe(2);

    const settled = await prisma.contest.findUnique({ where: { id: contest.id } });
    expect(settled!.settled).toBe(true);
    expect(settled!.escrowTotal).toBeCloseTo(0, 5);
  });

  it('settling an already-settled contest returns 409 (fast path)', async () => {
    const host = await seedPlayer(prisma, { balance: 0 });
    const opponent = await seedPlayer(prisma, { balance: 0 });
    const contest = await seedActiveContest(prisma, {
      hostId: host.id,
      opponentId: opponent.id,
      stake: STAKE,
    });
    const token = mintToken({ sub: host.id, email: host.email });

    const first = await settle(contest.id, token, host.id);
    expect(first.status).toBe(201);

    const second = await settle(contest.id, token, host.id);
    expect(second.status).toBe(409);
    expect(second.body.message).toBe('Contest already settled');

    const winner = await prisma.user.findUnique({ where: { id: host.id } });
    expect(winner!.balance).toBeCloseTo(expectedWinnerPayout(STAKE * 2), 5);
  });

  it('settle response serializes accepted participants only (M-2-01)', async () => {
    const host = await seedPlayer(prisma, { balance: 0 });
    const opponent = await seedPlayer(prisma, { balance: 0 });
    const invitee = await seedPlayer(prisma, { balance: 0 });
    const contest = await seedActiveContest(prisma, {
      hostId: host.id,
      opponentId: opponent.id,
      stake: STAKE,
    });
    await prisma.contestParticipant.create({
      data: { contestId: contest.id, userId: invitee.id, status: 'pending', stakeHeld: 0 },
    });
    const token = mintToken({ sub: host.id, email: host.email });

    const res = await settle(contest.id, token, host.id);
    expect(res.status).toBe(201);

    const participants = res.body.data.participants as Array<{ userId: string; status: string }>;
    expect(participants).toHaveLength(2);
    expect(participants.map((p) => p.userId)).not.toContain(invitee.id);
    expect(participants.every((p) => p.status === 'accepted')).toBe(true);
  });

  it('winner receipt reports the actually-credited payout (FIX-03 D-07)', async () => {
    const host = await seedPlayer(prisma, { balance: 0 });
    const opponent = await seedPlayer(prisma, { balance: 0 });
    const contest = await seedActiveContest(prisma, {
      hostId: host.id,
      opponentId: opponent.id,
      stake: STAKE,
    });
    const token = mintToken({ sub: host.id, email: host.email });

    const res = await settle(contest.id, token, host.id);
    expect(res.status).toBe(201);

    const winner = await prisma.user.findUnique({ where: { id: host.id } });
    const credited = winner!.balance;
    expect(credited).toBeCloseTo(expectedWinnerPayout(STAKE * 2), 5);

    // The mailed receipt must equal what was credited — not `escrow * 0.97`.
    // The service formats it with `winnerPayoutOut.toLocaleString()` (the
    // runtime-default locale, which `credited` shares). Assert against that
    // same locale-formatted value rather than stripping separators with a naive
    // regex: `en-US` renders 1900 as "1,900" but `de-DE` as "1.900", which a
    // `[^\d.]` strip would mis-parse as 1.9 (WR-05).
    const winnerMail = mailService.queueMail.mock.calls
      .map((call) => call[0] as { to: string; context: { payout: string } })
      .find((mail) => mail.to === host.email);
    expect(winnerMail).toBeDefined();
    expect(winnerMail!.context.payout).toBe(credited.toLocaleString());

    // The in-app notification reports the same figure.
    const winnerNotification = notificationsService.create.mock.calls
      .map((call) => ({ userId: call[0] as string, payload: call[1] as { info: string } }))
      .find((call) => call.userId === host.id);
    expect(winnerNotification).toBeDefined();
    expect(winnerNotification!.payload.info).toContain(formatCurrency(credited));
  });

  it('a transient notification failure cannot 500 a committed settlement (FIX-03 D-08)', async () => {
    const host = await seedPlayer(prisma, { balance: 0 });
    const opponent = await seedPlayer(prisma, { balance: 0 });
    const contest = await seedActiveContest(prisma, {
      hostId: host.id,
      opponentId: opponent.id,
      stake: STAKE,
    });
    const token = mintToken({ sub: host.id, email: host.email });

    notificationsService.create.mockRejectedValueOnce(new Error('expo unavailable'));

    const res = await settle(contest.id, token, host.id);
    expect(res.status).toBe(201);

    const winner = await prisma.user.findUnique({ where: { id: host.id } });
    expect(winner!.balance).toBeCloseTo(expectedWinnerPayout(STAKE * 2), 5);
    expect(winner!.wins).toBe(1);
  });
});
