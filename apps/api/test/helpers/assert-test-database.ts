/**
 * WR-09: fail closed before any destructive test operation.
 *
 * The e2e harness calls `cleanDatabase()` -- `deleteMany()` on notification,
 * transaction, bankAccount, userSession, userPermission, userRole and user --
 * from `beforeEach` AND `afterAll` in four spec files. If `DATABASE_URL_TEST`
 * is ever copied from a production connection string, a single
 * `pnpm test:e2e` destroys the live tables. There is no prompt and no
 * confirmation, so the guard has to live in code and it has to sit next to the
 * deleteMany calls, not only in the setup file.
 *
 * Deliberately dependency-free so `setup-e2e.ts` can import it before Jest
 * and the app module are loaded.
 */

/** A database name must contain `test` as its own word segment: `test`, `skillgap_test`, `app_test_1`. */
const TEST_DB_NAME = /(^|[_-])test([_-]|$)/i;

/** Extract the database name from a Postgres connection URL. Returns '' when absent/unparseable. */
export function testDatabaseName(url: string | undefined): string {
  if (!url) return '';
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return '';
  }
  return decodeURIComponent(parsed.pathname.replace(/^\//, ''));
}

/**
 * Throw unless `url` names a disposable test database.
 * Returns the database name so callers can log it.
 */
export function assertDisposableTestDatabase(
  url: string | undefined = process.env.DATABASE_URL,
  label = 'DATABASE_URL',
): string {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      `Refusing to run destructive e2e cleanup: NODE_ENV is "production". ` +
        `Unset NODE_ENV (or set it to "test") before running the suite.`,
    );
  }

  if (!url) {
    throw new Error(`Refusing to run destructive e2e cleanup: ${label} is not set.`);
  }

  const dbName = testDatabaseName(url);
  if (!dbName) {
    throw new Error(
      `Refusing to run destructive e2e cleanup: ${label} is not a parseable Postgres URL.`,
    );
  }

  if (!TEST_DB_NAME.test(dbName)) {
    throw new Error(
      `Refusing to run destructive e2e cleanup: ${label} points at database ` +
        `"${dbName}", whose name does not contain "test" as its own segment. ` +
        `It must name a disposable test database (e.g. "skillgap_test").`,
    );
  }

  return dbName;
}
