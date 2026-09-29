import * as path from 'path';
import * as dotenv from 'dotenv';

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

// Boot AppModule against the dedicated test database. ConfigModule does not
// override an already-set process.env value, so this wins over .env.
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;

// Deterministic JWT secret shared by the harness token minter and JwtStrategy.
process.env.JWT_ACCESS_SECRET = 'test-access-secret';
