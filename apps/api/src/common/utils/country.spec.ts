import { normalizeCountryToIso, isoToCountryName } from './country';

/**
 * Phase 7 / D-09 — unit coverage for country normalization.
 *
 * The region gate and the registration write path share this one contract: a
 * display name or ISO-2 code normalizes to a canonical upper-case ISO-2 code,
 * and anything unresolvable is `null` (never a default — a default would let an
 * unmapped country map to an allow-listed region).
 *
 * Pure unit spec (`rootDir: src`, `testRegex: .*\.spec\.ts$`): no DB, no DI.
 */
describe('normalizeCountryToIso', () => {
  describe('display names -> ISO-2', () => {
    it('maps the core markets', () => {
      expect(normalizeCountryToIso('Nigeria')).toBe('NG');
      expect(normalizeCountryToIso('Ghana')).toBe('GH');
      expect(normalizeCountryToIso('United States')).toBe('US');
      expect(normalizeCountryToIso('United Kingdom')).toBe('GB');
      expect(normalizeCountryToIso('Canada')).toBe('CA');
    });

    it('maps a comprehensive set of additional names (never a fallback)', () => {
      expect(normalizeCountryToIso('Brazil')).toBe('BR');
      expect(normalizeCountryToIso('India')).toBe('IN');
      expect(normalizeCountryToIso('Germany')).toBe('DE');
    });

    it('is case-insensitive for display names', () => {
      expect(normalizeCountryToIso('nigeria')).toBe('NG');
      expect(normalizeCountryToIso('UNITED STATES')).toBe('US');
    });
  });

  describe('ISO-2 passthrough', () => {
    it('upper-cases a lower-case code', () => {
      expect(normalizeCountryToIso('ng')).toBe('NG');
    });

    it('passes through an already upper-case code', () => {
      expect(normalizeCountryToIso('US')).toBe('US');
    });
  });

  describe('known two-letter aliases resolve before the ISO-2 passthrough', () => {
    // WR-02: `UK` must normalize to the canonical `GB`, not be returned
    // verbatim by the `/^[A-Za-z]{2}$/` passthrough. Otherwise a user stored as
    // `UK` (a colloquial code) is falsely denied against a `GB` allow-list.
    it('maps UK -> GB (not UK)', () => {
      expect(normalizeCountryToIso('UK')).toBe('GB');
      expect(normalizeCountryToIso('uk')).toBe('GB');
    });
  });

  describe('unresolvable input -> null', () => {
    it('returns null for an unknown name (never an allow-listed default)', () => {
      expect(normalizeCountryToIso('Atlantis')).toBeNull();
    });

    it('returns null for blank/empty/undefined/null', () => {
      expect(normalizeCountryToIso('')).toBeNull();
      expect(normalizeCountryToIso('   ')).toBeNull();
      expect(normalizeCountryToIso(undefined)).toBeNull();
      expect(normalizeCountryToIso(null)).toBeNull();
    });
  });
});

describe('isoToCountryName', () => {
  it('maps the core markets back to their canonical display names', () => {
    expect(isoToCountryName('NG')).toBe('Nigeria');
    expect(isoToCountryName('US')).toBe('United States');
    expect(isoToCountryName('GB')).toBe('United Kingdom');
    expect(isoToCountryName('CA')).toBe('Canada');
    expect(isoToCountryName('GH')).toBe('Ghana');
  });

  it('is case-insensitive', () => {
    expect(isoToCountryName('ng')).toBe('Nigeria');
  });

  it('returns null for unknown/blank/undefined/null', () => {
    expect(isoToCountryName('ZZ')).toBeNull();
    expect(isoToCountryName(undefined)).toBeNull();
    expect(isoToCountryName(null)).toBeNull();
    expect(isoToCountryName('')).toBeNull();
  });
});
