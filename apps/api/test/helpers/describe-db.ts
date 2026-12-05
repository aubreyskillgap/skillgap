/**
 * WR-10: skip database-backed suites cleanly when no test database is configured.
 *
 * `setupFiles` runs before every spec file, and the harness needs a dedicated
 * test database. A fresh clone without DATABASE_URL_TEST should get a clear
 * skip -- not a wall of identical uncaught errors -- while still running every
 * spec that does not need a database.
 *
 * setup-e2e.ts runs as a setupFile, so DATABASE_URL_TEST is already resolved
 * (or confirmed absent) by the time this module is evaluated.
 */
export const hasTestDatabase = Boolean(process.env.DATABASE_URL_TEST);

/** Use for any suite that boots AppModule or touches the database. */
export const describeDb = hasTestDatabase ? describe : describe.skip;
