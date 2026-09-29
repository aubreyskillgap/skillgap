import * as path from 'path';
import * as dotenv from 'dotenv';
import { assertDisposableTestDatabase } from './helpers/assert-test-database';

// Load the local (gitignored) env files so DATABASE_URL_TEST is available when
// e2e tests are run directly. `dotenv` never overrides an already-set var.
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

process.env.NODE_ENV = 'test';

if (!process.env.DATABASE_URL_TEST) {
  throw new Error(
    'DATABASE_URL_TEST is not set. Provision the dedicated test database and add ' +
      'DATABASE_URL_TEST to a local (gitignored) .env before running e2e tests.',
  );
}

// WR-09: presence is not enough -- `cleanDatabase()` deleteMany()s the user,
// transaction and notification tables, so a DATABASE_URL_TEST copied from a
// production connection string would destroy live data on a single run. Refuse
// anything that does not name a disposable test database.
assertDisposableTestDatabase(process.env.DATABASE_URL_TEST, 'DATABASE_URL_TEST');

// Boot AppModule against the dedicated test database. ConfigModule does not
// override an already-set process.env value, so this wins over .env.
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;

// Deterministic JWT secret shared by the harness token minter and JwtStrategy.
process.env.JWT_ACCESS_SECRET = 'test-access-secret';
