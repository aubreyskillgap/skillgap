import { RiInstagramLine, RiLinkedinBoxFill } from "react-icons/ri";
import { PiTiktokLogoLight } from "react-icons/pi";
import { SGX } from "@/lib/icons";

export const isAppLive = true;

/**
 * Last-resort download URLs. The primary source is the admin-managed release
 * policy (public settings -> appLinks, with the maintenance-exempt
 * /app/version route as fallback). These literals are used ONLY when every
 * settings read fails, so the marketing site always has a usable link and the
 * build can never fail on an API outage.
 */
export const APP_DOWNLOAD_FALLBACKS = {
  ios: "https://apps.apple.com/ng/app/skillgap-app/id6760603637",
  android: "https://skillgap.co/downloads/app-v1.1.1.apk",
} as const;

export const socialMediaLinks = [
  {
    name: "x",
    Icon: SGX,
    href: "https://x.com/SkillgapCo",
  },
  {
    name: "instagram",
    Icon: RiInstagramLine,
    href: "https://instagram.com/skillgap.co",
  },
  {
    name: "linkedin",
    Icon: RiLinkedinBoxFill,
    href: "https://linkedin.com/company/skillgap-co",
  },
  {
    name: "tiktok",
    Icon: PiTiktokLogoLight,
    href: "https://www.tiktok.com/@skillgap.co?_r=1&_t=ZS-95MkOJmqO6p",
  },
];

export const dashboardRootPath = "/dashboard";
