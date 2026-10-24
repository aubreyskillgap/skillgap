import type { Metadata } from 'next';
import { Fragment, Suspense } from 'react';
import LandingFooter from '@/components/landing/landing-footer';
import LandingHeader from '@/components/landing/landing-header';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { getContestPreview } from '@/lib/api/server';
import ContestPreviewCard from './_components/contest-preview-card';
import AvailableCta from './_components/available-cta';
import UnavailableCta from './_components/unavailable-cta';

type Props = { params: Promise<{ id: string }> };

const CANONICAL_BASE = 'https://skillgap.co';

/**
 * SHARE-02 / D-11: SSR + Open Graph for the shared contest link.
 *
 * The `(external)` route group is omitted from the public URL, so this file
 * resolves to the canonical plural path `/contests/[id]`. Metadata is always
 * `noindex,nofollow` (share links are for humans/app-open, not search) while
 * still emitting Open Graph tags for unfurling.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const canonical = `${CANONICAL_BASE}/contests/${id}`;
  const preview = await getContestPreview(id);

  if (!preview) {
    return {
      title: "Contest not available | Skillgap",
      description: "This contest isn't available on Skillgap.",
      openGraph: { type: 'website', url: canonical },
      robots: { index: false, follow: false },
    };
  }

  const categoryName = preview.category?.name ?? 'Skill';
  const stake = `₦${preview.stake.toLocaleString()}`;
  const title = `${categoryName} contest on Skillgap — ${stake}`;
  const description = `${preview.host.username} is hosting a ${stake} ${categoryName} contest. ${preview.participantCount} players. Open it in the Skillgap app.`;
  const image = preview.category?.image ?? preview.imageUrl ?? undefined;

  return {
    title,
    description,
    openGraph: {
      type: 'website',
      url: canonical,
      title,
      description,
      images: image ? [image] : [],
    },
    robots: { index: false, follow: false },
  };
}

export default async function ContestPreviewPage({ params }: Props) {
  const { id } = await params;

  return (
    <Fragment>
      <LandingHeader />
      {/* pt matches the fixed LandingHeader height (103px), same as the home page. */}
      <main className="pt-[104px] pb-20">
        <div className="landing-container mx-auto max-w-4xl py-10">
          <Suspense fallback={<PreviewSkeleton />}>
            <PreviewContent id={id} />
          </Suspense>
        </div>
      </main>
      <LandingFooter />
    </Fragment>
  );
}

/**
 * D-10: an available, non-terminal contest renders the preview card + happy
 * CTA; anything else (missing / private / settled / cancelled / API error)
 * renders the branded unavailable block. Both stay inside LandingHeader/Footer.
 */
async function PreviewContent({ id }: { id: string }) {
  const preview = await getContestPreview(id);

  if (!preview) {
    return <UnavailableCta />;
  }

  return (
    <div className="flex flex-col gap-8">
      <ContestPreviewCard preview={preview} />
      <AvailableCta id={id} />
    </div>
  );
}

function PreviewSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true">
      <Card>
        <CardContent className="flex items-center gap-4">
          <Skeleton className="h-16 w-16 rounded-xl" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-24" />
          </div>
        </CardContent>
      </Card>
      <p className="text-center text-grey-700 text-base">{`Loading contest…`}</p>
    </div>
  );
}
