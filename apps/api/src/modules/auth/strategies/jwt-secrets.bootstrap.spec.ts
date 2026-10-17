import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';

import { JwtStrategy } from './jwt.strategy';
import { RefreshTokenStrategy } from './refresh.strategy';

/**
 * SEC-01 / D-02 — the bootstrap-level half of the fail-fast proof.
 *
 * `JwtStrategy` and `RefreshTokenStrategy` call `requireConfig` from their
 * constructors, so `Test.createTestingModule(...).compile()` is the real
 * DI-construction failure point: if a secret is unset, `compile()` must reject.
 *
 * The module is deliberately MINIMAL. Importing `AppModule` would drag in
 * `GlobalCacheModule` (whose factory calls Redis `client.connect()`) and
 * `QueueModule`/`PrismaModule`, so the test would fail for the wrong reason
 * (ECONNREFUSED / timeout) instead of the expected missing-secret error.
 * `events.module.ts` is covered by the source scan in `require-config.spec.ts`,
 * not here (it fails earlier on `PrismaService` resolution).
 *
 * The throwaway `ConfigModule` ignores the real `.env` and process env, so the
 * missing-secret case is deterministic and never reads real secrets.
 */

const buildStrategies = (
  env: Record<string, string>,
): Promise<TestingModule> =>
  Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true, // never read apps/api/.env in the test
        ignoreEnvVars: true, // never read the real process env
        load: [() => env], // deterministic config
      }),
    ],
    providers: [JwtStrategy, RefreshTokenStrategy],
  }).compile();

describe('JWT secret fail-fast at bootstrap (SEC-01)', () => {
  it('rejects when JWT_ACCESS_SECRET is unset', async () => {
    await expect(buildStrategies({})).rejects.toThrow(
      /JWT_ACCESS_SECRET is required/,
    );
  });

  it('rejects when JWT_REFRESH_SECRET is unset', async () => {
    await expect(
      buildStrategies({ JWT_ACCESS_SECRET: 'a' }),
    ).rejects.toThrow(/JWT_REFRESH_SECRET is required/);
  });

  it('boots when both secrets are present', async () => {
    await expect(
      buildStrategies({ JWT_ACCESS_SECRET: 'a', JWT_REFRESH_SECRET: 'b' }),
    ).resolves.toBeDefined();
  });
});
