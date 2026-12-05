import { API_BASE_URL } from './base-url';
import { API_ENDPOINTS } from './endpoints';
import type { ContestPreview } from '@/types/contest-preview';
import type {
  AppDownloadLinks,
  PublicSystemSettings,
} from '@/types/system-settings';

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

/**
 * Quick task 261026-k07 — resolve the mobile download URLs for the marketing
 * site (CTAs, footer, header button, how-it-works buttons).
 *
 * Order:
 * 1. `GET /system-settings/public` -> `appLinks` (the dashboard-managed values,
 *    already resolved DB -> env by the API).
 * 2. If that read is null (e.g. `/system-settings/public` returns 503 while
 *    maintenance mode is ON) or yields no URLs, fall back to the
 *    maintenance-exempt `GET /app/version`, which serves the same DB+env URLs
 *    and shares the same cache tag. This is why the download link never
 *    disappears during maintenance (T-k07-05).
 *
 * Returns `null` (never throws) on any failure, so consumers can use
 * `APP_DOWNLOAD_FALLBACKS` and prerendering `/` can never fail the build.
 */
export async function getAppDownloadLinks(): Promise<AppDownloadLinks | null> {
  try {
    const settings = await getPublicSettings();
    const appLinks = settings?.appLinks;
    if (appLinks?.ios || appLinks?.android) {
      return {
        ios: appLinks.ios ?? null,
        android: appLinks.android ?? null,
      };
    }

    const res = await fetch(`${API_BASE_URL}${API_ENDPOINTS.APP.VERSION}`, {
      next: {
        revalidate: 300,
        tags: [PUBLIC_SETTINGS_CACHE_TAG],
      },
    });
    if (!res.ok) {
      return null;
    }

    const json = (await res.json()) as {
      data?: {
        updateUrls?: { ios?: unknown; android?: unknown };
      };
    } | null;
    const updateUrls = json?.data?.updateUrls;
    if (!updateUrls) {
      return null;
    }

    return {
      ios: typeof updateUrls.ios === 'string' ? updateUrls.ios : null,
      android: typeof updateUrls.android === 'string' ? updateUrls.android : null,
    };
  } catch {
    return null;
  }
}
