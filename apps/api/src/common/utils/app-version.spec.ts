import {
  APP_VERSION_PATTERN,
  compareAppVersions,
  normalizeVersionInput,
  parseAppUrl,
  parseAppVersion,
} from './app-version';

/**
 * Quick task 261026-k07 — read-path parsing coverage.
 *
 * These cases used to live in `app-version.service.spec.ts` (env-only policy).
 * They were relocated here when the service became a thin delegate to
 * `SystemSettingsService.getAppVersionPolicy()`, so the DB tier and the env
 * tier keep the same rejection/trimming guarantees.
 */
describe('app-version utils', () => {
  describe('parseAppVersion', () => {
    it.each(['1', '1.2', '1.2.3', '1.2.3.4', 'v1.2.3', 'V1.2.3'])(
      'accepts %s',
      (value) => {
        expect(APP_VERSION_PATTERN.test(value)).toBe(true);
        expect(parseAppVersion(value)).not.toBeNull();
      },
    );

    it('strips a single leading v', () => {
      expect(parseAppVersion('v1.2.3')).toBe('1.2.3');
      expect(parseAppVersion(' v1.2.3 ')).toBe('1.2.3');
      expect(normalizeVersionInput('V2.0.0')).toBe('2.0.0');
    });

    it.each(['1.2.x', 'latest', '1.2.3-', 'not a version', '', '   '])(
      'rejects %s',
      (value) => {
        expect(parseAppVersion(value)).toBeNull();
      },
    );

    it('rejects non-string input', () => {
      expect(parseAppVersion(undefined)).toBeNull();
      expect(parseAppVersion(null)).toBeNull();
      expect(parseAppVersion(123)).toBeNull();
    });

    it('accepts a prerelease/build suffix', () => {
      expect(parseAppVersion('1.2.3-beta.1')).toBe('1.2.3-beta.1');
      expect(parseAppVersion('1.2.3+build.5')).toBe('1.2.3+build.5');
    });
  });

  describe('parseAppUrl', () => {
    it('returns the trimmed URL for a valid https URL', () => {
      expect(parseAppUrl('  https://skillgap.co/downloads/app.apk  ')).toBe(
        'https://skillgap.co/downloads/app.apk',
      );
    });

    it.each([
      'http://skillgap.co/downloads/app.apk',
      'https://user:pass@skillgap.co/downloads/app.apk',
      'not a url',
      'javascript:alert(1)',
      '',
      '   ',
    ])('rejects %s', (value) => {
      expect(parseAppUrl(value)).toBeNull();
    });

    it('rejects non-string input', () => {
      expect(parseAppUrl(null)).toBeNull();
      expect(parseAppUrl(undefined)).toBeNull();
      expect(parseAppUrl(42)).toBeNull();
    });
  });

  describe('compareAppVersions', () => {
    it('compares numerically, not lexicographically', () => {
      expect(compareAppVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
      expect(compareAppVersions('1.9.0', '1.10.0')).toBeLessThan(0);
    });

    it('treats missing segments as zero', () => {
      expect(compareAppVersions('1.2', '1.2.0')).toBe(0);
      expect(compareAppVersions('1.2.1', '1.2')).toBeGreaterThan(0);
    });

    it('ignores pre-release/build when ordering', () => {
      expect(compareAppVersions('1.2.3-beta.1', '1.2.3')).toBe(0);
    });

    it('tolerates a leading v', () => {
      expect(compareAppVersions('v2.0.0', '2.0.0')).toBe(0);
    });
  });
});
