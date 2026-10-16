import { randomUUID } from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../src/prisma/prisma.service';
import { assertDisposableTestDatabase } from './assert-test-database';

export interface SeedUserOptions {
  id?: string;
  email?: string;
  username?: string;
  firstname?: string;
  lastname?: string;
  balance?: number;
  country?: string;
}

/**
 * Insert a real user row. The JwtAuthGuard re-fetches the user by `payload.email`,
 * so e2e tests must seed real users — JWT-only fixtures never exercise the guard chain.
 */
export async function seedUser(prisma: PrismaService, options: SeedUserOptions = {}) {
  const id = options.id ?? randomUUID();

  return prisma.user.create({
    data: {
      id,
      email: options.email ?? `user-${id}@example.com`,
      username: options.username ?? `user_${id.replace(/-/g, '').slice(0, 10)}`,
      firstname: options.firstname ?? 'Test',
      lastname: options.lastname ?? 'User',
      password: 'test-password-hash',
      status: 'active',
      balance: options.balance ?? 0,
      country: options.country ?? 'Nigeria',
      expoPushToken: null,
    },
  });
}

/**
 * Mint an access token shaped exactly like AuthService.getTokens signs
 * ({ sub, sid, email, roles, permissions }).
 */
export function mintToken(
  payload: { sub: string; email: string } & Partial<{ sid: string; roles: string[]; permissions: string[] }>,
): string {
  // WR-11: no fallback. test/setup-e2e.ts makes JWT_ACCESS_SECRET a hard
  // precondition, so a missing secret is a loud failure rather than a token
  // silently signed with a well-known value.
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    throw new Error(
      'JWT_ACCESS_SECRET is not set, refusing to mint a token with a fallback secret. ' +
        'test/setup-e2e.ts makes this a precondition.',
    );
  }

  const jwt = new JwtService({});
  return jwt.sign(
    {
      sub: payload.sub,
      sid: payload.sid ?? 'test-session',
      email: payload.email,
      roles: payload.roles ?? [],
      permissions: payload.permissions ?? [],
    },
    {
      secret,
      expiresIn: '1d',
    },
  );
}

/**
 * FK-safe cleanup: children before parents.
 *
 * WR-09: this is the destructive operation, so the disposable-database guard
 * lives HERE as well as in setup-e2e.ts. If a spec ever calls cleanDatabase
 * through a path that bypasses the setup file, it still cannot truncate
 * production tables.
 */
export async function cleanDatabase(prisma: PrismaService) {
  assertDisposableTestDatabase();
  // Contest-domain cleanup (children before parents). `Notification` is a child
  // of both `Contest` and `Transaction`; `Dispute`->`Contest` and
  // `Contest`->`User` are non-cascading; `ContestVote`/`ContestParticipant`/
  // `ContestChatMessage` are contest children. `Contest.winnerTeamId` is a
  // NON-cascading relation to `ContestTeam`, so `contest` must be deleted
  // BEFORE `contestTeam`; the contest cascade then removes its own teams, making
  // the trailing `contestTeam` delete a harmless no-op. `Earning` has no inbound
  // FKs; it is cleaned for settlement-test hygiene (performPayout writes it).
  // Private-chat cleanup (Phase 4 / plan 04-01). Children before parents:
  // `PrivateMessage` and `ConversationParticipant` are children of `Conversation`
  // (both cascade), and `ConversationParticipant` is a child of `User`, so these
  // must run before the `user` delete below. Deleting `privateMessage` then
  // `conversationParticipant` then `conversation` avoids FK errors and leaks.
  //
  // Broadcast cleanup (Phase 5 / plan 05-01): `BroadcastRecipient` and `PushToken`
  // are children of `Broadcast`/`User` (cascade), so they must be deleted before
  // `broadcast` and the `user` delete below to avoid FK errors and leaks.
  await prisma.broadcastRecipient.deleteMany();
  await prisma.broadcast.deleteMany();
  await prisma.pushToken.deleteMany();
  await prisma.privateMessage.deleteMany();
  await prisma.conversationParticipant.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.contestVote.deleteMany();
  await prisma.contestChatMessage.deleteMany();
  await prisma.contestParticipant.deleteMany();
  await prisma.disputeMessage.deleteMany();
  await prisma.dispute.deleteMany();
  await prisma.contest.deleteMany();
  await prisma.contestTeam.deleteMany();
  await prisma.earning.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.bankAccount.deleteMany();
  await prisma.userSession.deleteMany();
  await prisma.userPermission.deleteMany();
  await prisma.userRole.deleteMany();
  await prisma.user.deleteMany();
}

export interface MockFetchResult {
  status?: number;
  body: any;
}

/**
 * Replace `global.fetch` with a jest mock returning canned responses.
 * Returns the jest.fn() so callers can assert on call counts if needed.
 */
export function mockPaystackFetch(
  impl: (url: string, init?: any) => MockFetchResult,
): jest.Mock {
  const mock = jest.fn(async (url: any, init?: any) => {
    const result = impl(String(url), init);
    const status = result.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => result.body,
    };
  });

  (global as any).fetch = mock;
  return mock;
}

/** Canned successful Paystack verify response for `reference` (amount in kobo). */
export function mockVerifySuccess(reference: string, amountKobo: number): jest.Mock {
  return mockPaystackFetch((url) => {
    if (url.includes(`/transaction/verify/${reference}`)) {
      return {
        body: {
          status: true,
          data: { status: 'success', amount: amountKobo, reference },
        },
      };
    }
    return { status: 404, body: { status: false, message: 'Not found' } };
  });
}
