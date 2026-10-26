/**
 * Quick task 261026-k07 — shared release-policy primitives.
 *
 * These pure helpers are the single implementation shared by:
 * - `UpdateSystemSettingsDto` (write-boundary validation),
 * - `SystemSettingsService.getAppVersionPolicy()` (DB -> env resolution), and
 * - `AppVersionService` (the public `/app/version` contract).
 *
 * They never log and never throw: callers decide whether a rejected value
 * should fall through to the next tier (read path) or become a 400 (write path).
 */

export interface AppVersionInfo {
  latestVersion: string | null;
  minimumVersion: string | null;
  updateUrls: { ios: string | null; android: string | null };
}

/**
 * Marketing version only: `1`, `1.2`, `1.2.3`, `1.2.3.4`, optionally with a
 * leading `v` and an optional `-prerelease` / `+build` suffix.
 *
 * The optional `v` matches the mobile comparator, which strips `^v` before
 * comparing; values are normalized (v stripped) on write and on read so stored
 * values always match the canonical form.
 */
export const APP_VERSION_PATTERN =
  /^[vV]?[0-9]+(\.[0-9]+){0,3}([+-][0-9A-Za-z.-]+)?$/;

export const APP_VERSION_MESSAGE =
  'must be a version like 1, 1.2, or 1.2.3 (an optional leading "v" is allowed)';

/** Trim and strip exactly one leading `v`/`V`. */
export function normalizeVersionInput(value: string): string {
  return value.trim().replace(/^[vV]/, '');
}

/**
 * Return the canonical (trimmed, `v`-stripped) version string, or `null` when
 * the value is blank / not a valid marketing version.
 */
export function parseAppVersion(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const canonical = normalizeVersionInput(trimmed);
  if (!APP_VERSION_PATTERN.test(canonical)) {
    return null;
  }
  return canonical;
}

/**
 * Return the trimmed URL when it is an absolute `https:` URL without embedded
 * credentials, otherwise `null`.
 *
 * Both tiers (DB and env) go through this so a manual DB write can never emit
 * an unsafe href / `window.open` target (T-k07-01).
 */
export function parseAppUrl(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') {
    return null;
  }

  if (parsed.username || parsed.password) {
    return null;
  }

  return trimmed;
}

/** Numeric segments of a version, ignoring any pre-release/build suffix. */
function versionSegments(value: string): number[] {
  const core = normalizeVersionInput(value).split(/[+-]/)[0] ?? '';
  return core.split('.').map((segment) => {
    const parsed = Number.parseInt(segment, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  });
}

/**
 * Numeric-segment comparison so `1.10.0 > 1.9.0`. Missing segments count as 0,
 * so `1.2` and `1.2.0` compare equal; pre-release/build suffixes are ignored
 * for ordering (matching the mobile comparator's practical rules).
 */
export function compareAppVersions(a: string, b: string): number {
  const left = versionSegments(a);
  const right = versionSegments(b);
  const length = Math.max(left.length, right.length);

  for (let i = 0; i < length; i += 1) {
    const x = left[i] ?? 0;
    const y = right[i] ?? 0;
    if (x !== y) {
      return x > y ? 1 : -1;
    }
  }

  return 0;
}
