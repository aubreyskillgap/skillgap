'use client';

import { APP_DOWNLOAD_FALLBACKS, isAppLive } from '@/lib/constants';
import { useAppLinks } from '@/providers/app-links-provider';
import { useCallback, useMemo } from 'react';

/**
 * Quick task 261026-k07 — resolves the download target from the request-scoped
 * `AppLinksProvider` (fed by the `(external)` layout from the admin-managed
 * release policy). The shipped constants are a last resort only.
 */
export default function useAppDownloadLink() {
  const links = useAppLinks();

  const deviceType = useMemo(() => {
    if (typeof window === 'undefined') return;

    const userAgent = navigator.userAgent.toLowerCase();
    if (/android/i.test(userAgent)) return 'android';
    if (/iphone|ipad|ipod/i.test(userAgent)) return 'ios';

    return undefined;
  }, []);

  const handleDownloadApp = useCallback(
    (type = deviceType) => {
      if (!isAppLive) return;

      const appDownloadLink =
        type === 'android'
          ? (links?.android ?? APP_DOWNLOAD_FALLBACKS.android)
          : (links?.ios ?? APP_DOWNLOAD_FALLBACKS.ios);

      window.open(appDownloadLink, '_blank');
    },
    [deviceType, links],
  );

  return { handleDownloadApp };
}
