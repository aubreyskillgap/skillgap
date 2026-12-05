import AppDownloadCtas from '@/components/shared/app-download-ctas';
import OpenInAppButton from './open-in-app-button';

/**
 * D-09: the only web actions are `Open in app` and the store downloads — never a
 * web Join button. The downloads reuse the home-page pair (AppDownloadCtas), so
 * the oversized bare Play triangle and the duplicate "Download the app" button
 * that used to sit here cannot come back.
 */
export default function AvailableCta({ id }: { id: string }) {
  return (
    <div className="flex flex-col items-center gap-5">
      <OpenInAppButton id={id} />
      <p className="text-grey-700 text-base text-center">
        {`Didn't open? Tap "Open in app" or download Skillgap below.`}
      </p>
      <AppDownloadCtas />
    </div>
  );
}
