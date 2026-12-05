'use client';

import { Fragment } from 'react';
import { useParams } from 'next/navigation';
import LandingHeader from '@/components/landing/landing-header';
import { Button } from '@/components/ui/button';
import OpenInAppButton from './_components/open-in-app-button';

/**
 * UI-SPEC #6: unexpected render errors on the fallback route show the branded
 * error block with `Try again` (reset) and `Open in app`. Fetch failures are
 * swallowed to `null` by `getContestPreview` (M2) and route to the unavailable
 * branch instead; this boundary covers any other render-time failure.
 *
 * NOTE: `LandingFooter` is an async Server Component (06-04, request-scoped
 * settings), so it cannot be imported into this client boundary. The header
 * (client) is retained for branding.
 */
export default function ContestPreviewError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === 'string' ? params.id : '';

  return (
    <Fragment>
      <LandingHeader />
      {/* pt matches the fixed LandingHeader height (103px), same as the home page. */}
      <main className="pt-[104px] pb-20">
        <div className="landing-container mx-auto max-w-4xl py-10">
          <div className="flex flex-col items-center gap-4 text-center">
            <h1 className="text-3xl font-semibold tracking-tight text-lil-dark-blue">
              {`We couldn't load this contest.`}
            </h1>
            <p className="text-grey-700 text-lg">
              {`Check your connection and try again, or open it in the Skillgap app anyway.`}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button onClick={() => reset()}>Try again</Button>
              {id ? <OpenInAppButton id={id} /> : null}
            </div>
          </div>
        </div>
      </main>
    </Fragment>
  );
}
