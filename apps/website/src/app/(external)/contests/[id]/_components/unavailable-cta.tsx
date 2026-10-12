'use client';

import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import useAppDownloadLink from '@/hooks/use-app-download-link';

/**
 * D-10: the branded unavailable block for a missing / private / settled /
 * cancelled / errored contest. Never a blank page; still inside the page's
 * LandingHeader/LandingFooter chrome.
 */
export default function UnavailableCta() {
  const { handleDownloadApp } = useAppDownloadLink();

  return (
    <Card className="items-center text-center">
      <CardContent className="flex flex-col items-center gap-4">
        <h1 className="text-3xl font-semibold tracking-tight text-lil-dark-blue">
          {`This contest isn't available`}
        </h1>
        <p className="text-grey-700 text-lg">
          {`It may be private, already settled, or the link is no longer valid. You can still download Skillgap and browse other contests.`}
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
        <Button onClick={() => handleDownloadApp()}>Download the app</Button>
      </CardContent>
    </Card>
  );
}
