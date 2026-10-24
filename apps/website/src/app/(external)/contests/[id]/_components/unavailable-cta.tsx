import { Card, CardContent } from '@/components/ui/card';
import AppDownloadCtas from '@/components/shared/app-download-ctas';

/**
 * D-10: the branded unavailable block for a missing / private / settled /
 * cancelled / errored contest. Never a blank page; still inside the page's
 * LandingHeader/LandingFooter chrome. Downloads reuse the home-page pair.
 */
export default function UnavailableCta() {
  return (
    <Card className="items-center text-center">
      <CardContent className="flex flex-col items-center gap-5">
        <h1 className="text-3xl font-semibold tracking-tight text-lil-dark-blue">
          {`This contest isn't available`}
        </h1>
        <p className="text-grey-700 text-lg">
          {`It may be private, already settled, or the link is no longer valid. You can still download Skillgap and browse other contests.`}
        </p>
        <AppDownloadCtas />
      </CardContent>
    </Card>
  );
}
