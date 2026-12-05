import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';

import { requireConfig } from './require-config';

/**
 * SEC-01 / D-02 — unit coverage for the fail-closed config helper, plus a
 * source scan that keeps the no-fallback guarantee honest across `src`.
 *
 * Pure unit spec (`rootDir: src`, `testRegex: .*\.spec\.ts$`): no DB, no DI.
 * The scan below is what pins the "no hardcoded JWT secret fallback" claim —
 * it fails if a retired literal reappears or if any consumer stops routing its
 * secret through `requireConfig`.
 */

const stubConfig = (
  values: Record<string, string | undefined | null>,
): ConfigService =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

describe('requireConfig', () => {
  it('returns the configured value verbatim when present', () => {
    expect(
      requireConfig(
        stubConfig({ JWT_ACCESS_SECRET: 'a-real-secret' }),
        'JWT_ACCESS_SECRET',
      ),
    ).toBe('a-real-secret');
  });

  it('throws when the value is undefined', () => {
    expect(() =>
      requireConfig(stubConfig({}), 'JWT_ACCESS_SECRET'),
    ).toThrow(/JWT_ACCESS_SECRET is required/);
  });

  it('throws when the value is an empty string', () => {
    expect(() =>
      requireConfig(
        stubConfig({ JWT_REFRESH_SECRET: '' }),
        'JWT_REFRESH_SECRET',
      ),
    ).toThrow(/JWT_REFRESH_SECRET is required/);
  });

  it('throws when the value is null (a falsy get() result must not pass)', () => {
    expect(() =>
      requireConfig(
        stubConfig({ JWT_ACCESS_SECRET: null }),
        'JWT_ACCESS_SECRET',
      ),
    ).toThrow(/JWT_ACCESS_SECRET is required/);
  });

  it('names only the missing key and never leaks a configured secret (T-8-07)', () => {
    const secret = 'super-secret-value-should-not-leak';
    // A sibling secret is present while the requested key is absent. The error
    // message must name the missing key and must not contain the sibling value.
    const config = stubConfig({ JWT_REFRESH_SECRET: secret });
    let message = '';
    try {
      requireConfig(config, 'JWT_ACCESS_SECRET');
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).toMatch(/JWT_ACCESS_SECRET/);
    expect(message).not.toContain(secret);
  });
});

const SRC_ROOT = path.resolve(__dirname, '../..');

const collectTsFiles = (dir: string): string[] => {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (entry.name === 'generated' || entry.name === 'node_modules') continue;
      files.push(...collectTsFiles(path.join(dir, entry.name)));
    } else if (
      entry.isFile() &&
      entry.name.endsWith('.ts') &&
      !entry.name.endsWith('.spec.ts')
    ) {
      files.push(path.join(dir, entry.name));
    }
  }
  return files;
};

describe('JWT secret no-fallback source scan (SEC-01)', () => {
  const files = collectTsFiles(SRC_ROOT);

  it('walks src and finds source files (the scan is not silently empty)', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it('contains no quoted at-secret / rt-secret fallback literal in src', () => {
    // Match QUOTED string forms only. `require-config.ts`'s explanatory comment
    // names the retired literals inside backticks, so a quoted-literal match is
    // both sufficient and immune to review finding 7: a naive `//` comment-strip
    // over-strips code after a URL string (e.g. `https://...`) and weakens the
    // scan (fails open). No `//`/`/* */` strip is performed.
    const fallbackLiteral = /['"](at-secret|rt-secret)['"]/;
    const offenders = files.filter((file) =>
      fallbackLiteral.test(fs.readFileSync(file, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  // Per-file counts (2 + 1 + 1 + 1 = 5 sites). Counting per file — rather than a
  // bare aggregate — means a site that MOVES still fails, closing review
  // finding 7-adjacent.
  const consumers: Array<{ file: string; count: number }> = [
    { file: 'modules/auth/strategies/jwt.strategy.ts', count: 1 },
    { file: 'modules/auth/strategies/refresh.strategy.ts', count: 1 },
    { file: 'modules/auth/auth.service.ts', count: 2 },
    { file: 'modules/events/events.module.ts', count: 1 },
  ];

  it.each(consumers)(
    '$file still calls requireConfig( exactly $count time(s)',
    ({ file, count }) => {
      const source = fs.readFileSync(path.join(SRC_ROOT, file), 'utf8');
      const occurrences = source.match(/requireConfig\(/g) ?? [];
      expect(occurrences.length).toBe(count);
    },
  );
});
