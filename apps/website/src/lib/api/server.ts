import { API_ENDPOINTS } from './endpoints';
import type { ContestPreview } from '@/types/contest-preview';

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
