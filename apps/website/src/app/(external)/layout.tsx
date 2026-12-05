import type { ReactNode } from 'react';
import { getAppDownloadLinks } from '@/lib/api/server';
import { AppLinksProvider } from '@/providers/app-links-provider';

/**
 * Quick task 261026-k07 — scopes the release-link lookup to the marketing route
 * group so the dashboard (and every other route) is untouched.
 *
 * `getAppDownloadLinks()` never throws, so prerendering these routes cannot fail
 * the build when the API is unreachable.
 */
export default async function ExternalLayout({
  children,
}: {
  children: ReactNode;
}) {
  const appLinks = await getAppDownloadLinks();

  return <AppLinksProvider value={appLinks}>{children}</AppLinksProvider>;
}
