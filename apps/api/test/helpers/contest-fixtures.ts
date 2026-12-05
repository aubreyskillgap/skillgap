import { PrismaService } from '../../src/prisma/prisma.service';
import { SystemSettingsService } from '../../src/modules/system-settings/system-settings.service';
import { seedUser, SeedUserOptions } from './db';

/**
 * Contest-settlement test fixtures built on the Phase 1 harness.
 *
 * `createContest`/`acceptContest` reject any user without exactly one `user`
 * role (`contests.service.ts` role gates), so `seedPlayer` must attach the role.
 */

export type ContestSettingsOverrides = {
  platformCommission?: number;
  platformCommissionType?: 'percentage' | 'fixed';
  refereeCommission?: number;
  refereeCommissionType?: 'percentage' | 'fixed';
  minStake?: number;
};

/**
 * Upsert the singleton settings row with test values, then warm the in-memory
 * cache so the service reads the seeded values (mirrors the payments.deposit
 * `beforeAll`). Call this once per spec file, before any test, while the cache
 * is still cold — `getSettings()` returns the cached object for 60s thereafter.
 */
export async function seedContestSettings(
  prisma: PrismaService,
  settingsService: SystemSettingsService,
  overrides: ContestSettingsOverrides = {},
) {
  const settings = await prisma.systemSettings.upsert({
    where: { id: 'default' },
    update: overrides,
    create: { id: 'default', ...overrides },
  });
  await settingsService.getSettings();
  return settings;
}

/**
 * Seed a user with exactly the `user` role. Returns the created user.
 */
export async function seedPlayer(prisma: PrismaService, options: SeedUserOptions = {}) {
  const user = await seedUser(prisma, options);
  const role = await prisma.role.upsert({
    where: { name: 'user' },
    update: {},
    create: { name: 'user' },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    update: {},
    create: { userId: user.id, roleId: role.id },
  });
  return user;
}

export interface SeedActiveContestOptions {
  hostId: string;
  opponentId: string;
  stake: number;
}

/**
 * Seed an accepted, active 1v1 contest with `escrowTotal = stake * 2`.
 * Bypasses `createContest` (no stake deduction) so tests can control balances.
 */
export async function seedActiveContest(prisma: PrismaService, options: SeedActiveContestOptions) {
  const { hostId, opponentId, stake } = options;

  return prisma.contest.create({
    data: {
      hostId,
      opponentId,
      stake,
      escrowTotal: stake * 2,
      state: 'active',
      settled: false,
      isOpen: false,
      isGroup: false,
      isTeamBased: false,
      participants: {
        create: [
          { userId: hostId, status: 'accepted', stakeHeld: stake },
          { userId: opponentId, status: 'accepted', stakeHeld: stake },
        ],
      },
    },
    include: { participants: true },
  });
}
