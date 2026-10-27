'use client';

import { createContext, type ReactNode, useContext } from 'react';
import type { AppDownloadLinks } from '@/types/system-settings';

/**
 * Quick task 261026-k07 — request-scoped download links for the marketing route
 * group.
 *
 * The `(external)` layout (async server component) resolves them once and feeds
 * this provider, so the existing client buttons (header, how-it-works) pick up
 * dashboard-managed URLs without prop threading. `null` means "nothing
 * resolved" — consumers fall back to `APP_DOWNLOAD_FALLBACKS`.
 */
const AppLinksContext = createContext<AppDownloadLinks | null>(null);

export function AppLinksProvider({
  value,
  children,
}: {
  value: AppDownloadLinks | null;
  children: ReactNode;
}) {
  return (
    <AppLinksContext.Provider value={value}>{children}</AppLinksContext.Provider>
  );
}

export function useAppLinks(): AppDownloadLinks | null {
  return useContext(AppLinksContext);
}
