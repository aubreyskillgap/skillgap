import * as path from 'path';
import * as dotenv from 'dotenv';
import { assertDisposableTestDatabase } from './helpers/assert-test-database';

// Load the local (gitignored) env files so DATABASE_URL_TEST is available when
// e2e tests are run directly. `dotenv` never overrides an already-set var.
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

process.env.NODE_ENV = 'test';

if (!process.env.DATABASE_URL_TEST) {
  // WR-10: warn, do not throw. This file is a setupFile, so throwing here
  // produced one identical uncaught error per spec file on a fresh clone. The
  // database-backed suites skip themselves via `describeDb` (see
  // helpers/describe-db.ts) instead, so a missing test database costs coverage
  // loudly but never fails the run.
  console.warn(
    '[e2e] DATABASE_URL_TEST is not set - database-backed specs will be skipped. ' +
      'Provision the dedicated test database and add DATABASE_URL_TEST to a local ' +
      '(gitignored) .env to run them.',
  );
} else {
  // WR-09: presence is not enough -- `cleanDatabase()` deleteMany()s the user,
  // transaction and notification tables, so a DATABASE_URL_TEST copied from a
  // production connection string would destroy live data on a single run.
  // Refuse anything that does not name a disposable test database.
  assertDisposableTestDatabase(process.env.DATABASE_URL_TEST, 'DATABASE_URL_TEST');

  // Boot AppModule against the dedicated test database. ConfigModule does not
  // override an already-set process.env value, so this wins over .env.
  process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;

  // WR-11: the signing secret is an explicit precondition, never a fallback.
  // skillgap-auth-rbac is unambiguous: "never add a JWT fallback secret". An
  // unconditional override here meant a silently-unset secret produced tokens
  // signed with a well-known value -- which, in the shared-environment
  // scenario WR-09 guards against, is exactly what authenticates -- and the
  // harness could not detect a misconfigured JwtStrategy secret, because every
  // minted token would still verify against the fallback.
  if (!process.env.JWT_ACCESS_SECRET) {
    throw new Error(
      'JWT_ACCESS_SECRET must be set to run e2e specs. Any test-only value is fine ' +
        '(e.g. JWT_ACCESS_SECRET=e2e-only-secret), but it must be set deliberately.',
    );
  }
}
