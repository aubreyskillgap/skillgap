import Image from 'next/image';

import { Button } from '@/components/ui/button';
import { getAppDownloadLinks } from '@/lib/api/server';
import { APP_DOWNLOAD_FALLBACKS } from '@/lib/constants';
import { cn } from '@/lib/utils';

const APP_STORE_BADGE_URL =
  'https://res.cloudinary.com/dv3jszmrc/image/upload/v1715622183/app-store-download_k9qctu.png';
const PLAY_ICON_URL = '/images/google-play.png';

/**
 * The single source of truth for the "get the app" pair: the App Store badge
 * plus the dark Play-icon `Download App` button that opens the Android APK.
 *
 * Quick task 261026-k07: an async server component so both hrefs come from the
 * admin-managed release policy (`getAppDownloadLinks()`), with the shipped
 * constants only as a last resort when every settings read fails.
 *
 * Never render the Play image (`public/images/google-play.png`) in a store-badge
 * box: it is a bare 96x96 triangle, not a wide badge, and Tailwind preflight's
 * `img { height: auto }` blows it up to ~207px tall. It is only ever valid at
 * icon size inside the dark button — exactly as it is used here.
 */
export default async function AppDownloadCtas({
  className,
}: {
  className?: string;
}) {
  const appLinks = await getAppDownloadLinks();
  const appStoreUrl = appLinks?.ios ?? APP_DOWNLOAD_FALLBACKS.ios;
  const androidUrl = appLinks?.android ?? APP_DOWNLOAD_FALLBACKS.android;

  return (
    <div className={cn('flex flex-wrap items-center justify-center gap-3', className)}>
      <a href={appStoreUrl} target="_blank" rel="noopener noreferrer" className="flex items-center">
        <Image
          src={APP_STORE_BADGE_URL}
          alt="Download on the App Store"
          width={207}
          height={70}
          className="h-16 w-auto"
        />
      </a>
      <Button asChild className="h-16 rounded-lg bg-gray-950 px-6 text-lg text-white hover:bg-black">
        <a href={androidUrl} target="_blank" rel="noopener noreferrer">
          <Image src={PLAY_ICON_URL} alt="" width={35} height={35} className="size-[35px]" />
          Download App
        </a>
      </Button>
    </div>
  );
}
