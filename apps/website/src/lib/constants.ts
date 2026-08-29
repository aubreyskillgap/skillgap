import { RiInstagramLine, RiLinkedinBoxFill } from "react-icons/ri";
import { PiTiktokLogoLight } from "react-icons/pi";
import { SGX } from "@/lib/icons";

export const isAppLive = true;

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
