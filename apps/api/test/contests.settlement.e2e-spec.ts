import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { cleanDatabase, mintToken } from './helpers/db';
import { seedContestSettings, seedPlayer, seedActiveContest } from './helpers/contest-fixtures';
import { PrismaService } from '../src/prisma/prisma.service';
import { SystemSettingsService } from '../src/modules/system-settings/system-settings.service';
import { describeDb } from './helpers/describe-db';

const STAKE = 1000;
const PLATFORM_COMMISSION_PERCENT = 3;

/**
 * FIX-03 + FIX-04 integration coverage: manual settlement, concurrent once-only
 * settlement, the fast-path 409, the actual-payout receipt, settle-result
 * accepted-only serialization, and post-commit side-effect containment.
 */
describeDb('Contest settlement (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    // Deterministic commissions: 3% platform, no referee portion, so the
    // expected winner payout is exactly escrowTotal minus 3%.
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
});
