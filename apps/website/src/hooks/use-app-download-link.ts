import { isAppLive } from "@/lib/constants";
import { useCallback, useMemo } from "react";

export default function useAppDownloadLink() {
  const deviceType = useMemo(() => {
    if (typeof window === "undefined") return;

    const userAgent = navigator.userAgent.toLowerCase();
    if (/android/i.test(userAgent)) return "android";
    if (/iphone|ipad|ipod/i.test(userAgent)) return "ios";

    return undefined;
  }, []);

  const handleDownloadApp = useCallback(
    (type = deviceType) => {
      if (!isAppLive) return;

      const appDownloadLink =
        type === "android"
          ? "https://skillgap.co/downloads/app-v1.0.3.apk"
          : "https://apps.apple.com/ng/app/skillgap-app/id6760603637";

      window.open(appDownloadLink, "_blank");
    },
    [deviceType],
  );

  return { handleDownloadApp };
}
