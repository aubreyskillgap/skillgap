'use client';

import Image from 'next/image';
import { Button } from '@/components/ui/button';
import useAppDownloadLink from '@/hooks/use-app-download-link';
import OpenInAppButton from './open-in-app-button';

/**
 * D-09: the only web actions are `Open in app` and `Download the app` — never a
 * web Join button. Store badges are static assets; the secondary CTA resolves
 * the correct store/APK via `useAppDownloadLink()`.
 */
export default function AvailableCta({ id }: { id: string }) {
  const { handleDownloadApp } = useAppDownloadLink();

  return (
    <div className="flex flex-col items-center gap-4">
      <OpenInAppButton id={id} />
      <p className="text-grey-700 text-base text-center">
        {`Didn't open? Tap "Open in app" or download Skillgap below.`}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <a
          href="https://apps.apple.com/ng/app/skillgap-app/id6760603637"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center"
        >
          <Image
            src="https://res.cloudinary.com/dv3jszmrc/image/upload/v1715622183/app-store-download_k9qctu.png"
            alt="Download on the App Store"
            width={207}
            height={70}
            className="max-lg:w-48"
          />
        </a>
        <a
          href="https://skillgap.co/downloads/app-v1.0.3.apk"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center"
        >
          <Image
            src="/images/google-play.png"
            alt="Download on Google Play"
            width={207}
            height={70}
            className="max-lg:w-48"
          />
        </a>
      </div>
      <Button variant="outline" onClick={() => handleDownloadApp()}>
        Download the app
      </Button>
    </div>
  );
}
