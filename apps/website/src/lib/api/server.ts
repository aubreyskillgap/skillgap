import { API_ENDPOINTS } from './endpoints';
import type { ContestPreview } from '@/types/contest-preview';
import type { PublicSystemSettings } from '@/types/system-settings';

/**
 * Server-only API helpers (no `'use client'`).
 *
 * Every fetch is wrapped in `try/catch` and returns `null` on ANY failure
 * (network error, DNS, non-2xx, or unparseable JSON). This is required because
 * once `LandingFooter` becomes async these reads run during
 * `npx nx build @skillgap/web` (ISR prebuild), so an unguarded rejection could
 * fail the production build even though the page promises a fallback (review
 * M2 / T-06-07b). `null` drives the unavailable/fallback branch.
 */

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || 'https://api.skillgap.co/api/v1';

/**
 * Cache tag for the secret-free public settings payload consumed by the
 * marketing footer and the policy page.
 *
 * The read is intentionally still time-cached (`revalidate: 300`), but the tag
 * makes that cache purgeable: `POST /api/revalidate/public-settings` (called by
 * the System Settings save mutation) calls `revalidateTag` with this tag, so an
 * admin save propagates on the next normal load/navigation instead of waiting
 * out the TTL or requiring a hard refresh.
 */
export const PUBLIC_SETTINGS_CACHE_TAG = 'public-settings';

/**
 * Fetch the anonymous contest preview for SSR / Open Graph unfurling.
 * Returns `null` (never throws) when the contest is unavailable or the API
 * cannot be reached.
 */
export async function getContestPreview(
  id: string,
): Promise<ContestPreview | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}${API_ENDPOINTS.CONTESTS.PREVIEW(id)}`,
      { next: { revalidate: 300 } },
    );
    if (!res.ok) {
      return null;
    }
    const json = await res.json();
    return (json?.data ?? null) as ContestPreview | null;
  } catch {
    return null;
  }
}

/**
 * Fetch the secret-free public contact/social settings for SSR rendering of
 * the footer/policy pages. Returns `null` (never throws) on any error so a
 * build-time/API failure falls back to the hardcoded `constants.ts` values
 * (D-15 / review M2). Server-only, `revalidate: 300` (D-14) plus a cache tag so
 * an admin save can purge it on demand (see `PUBLIC_SETTINGS_CACHE_TAG`).
 */
export async function getPublicSettings(): Promise<PublicSystemSettings | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}${API_ENDPOINTS.SYSTEM_SETTINGS.PUBLIC}`,
      {
        next: {
          revalidate: 300,
          tags: [PUBLIC_SETTINGS_CACHE_TAG],
        },
      },
    );
    if (!res.ok) {
      return null;
    }
    const json = await res.json();
    return (json?.data ?? null) as PublicSystemSettings | null;
  } catch {
    return null;
  }
}
