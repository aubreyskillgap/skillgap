import Image from "next/image";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const APP_STORE_URL = "https://apps.apple.com/ng/app/skillgap-app/id6760603637";
const ANDROID_APK_URL = "https://skillgap.co/downloads/app-v1.0.3.apk";
const APP_STORE_BADGE_URL =
  "https://res.cloudinary.com/dv3jszmrc/image/upload/v1715622183/app-store-download_k9qctu.png";
const PLAY_ICON_URL = "/images/google-play.png";

/**
 * The single source of truth for the "get the app" pair: the App Store badge
 * plus the dark Play-icon `Download App` button that opens the Android APK.
 *
 * Never render the Play image (`public/images/google-play.png`) in a store-badge
 * box: it is a bare 96x96 triangle, not a wide badge, and Tailwind preflight's
 * `img { height: auto }` blows it up to ~207px tall. It is only ever valid at
 * icon size inside the dark button — exactly as it is used here.
 */
export default function AppDownloadCtas({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center justify-center gap-3", className)}>
      <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" className="flex items-center">
        <Image
          src={APP_STORE_BADGE_URL}
          alt="Download on the App Store"
          width={207}
          height={70}
          className="h-16 w-auto"
        />
      </a>
      <Button asChild className="h-16 rounded-lg bg-gray-950 px-6 text-lg text-white hover:bg-black">
        <a href={ANDROID_APK_URL} target="_blank" rel="noopener noreferrer">
          <Image src={PLAY_ICON_URL} alt="" width={35} height={35} className="size-[35px]" />
          Download App
        </a>
      </Button>
    </div>
  );
}
