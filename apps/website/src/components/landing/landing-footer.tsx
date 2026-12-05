import Image from "next/image";
import ScrollLink from "@/components/shared/scroll-link";
import { APP_DOWNLOAD_FALLBACKS, isAppLive, socialMediaLinks } from "@/lib/constants";
import { cn } from "@/lib/utils";
import ShouldRender from "@/components/shared/should-render";
import CustomLink from "@/components/shared/custom-link";
import FooterContainer from "@/components/shared/footer-container";
import { Button } from "../ui/button";
import { getAppDownloadLinks, getPublicSettings } from "@/lib/api/server";

// Module-scoped link groups that do NOT depend on request-scoped settings.
// The `Contact` rows are rendered INSIDE the async component (from the awaited
// settings) because a module-scoped array cannot read `getPublicSettings()`
// (review N1/NEW-D).
const useFulLinks = [
  {
    title: "Company",
    links: [
      {
        label: "About Us",
        href: "/about",
        isSamePage: false,
      },
      {
        label: "How It Works",
        href: "howItWorks",
        isSamePage: true,
      },
      {
        label: "FAQs",
        href: "faqs",
        isSamePage: true,
      },
    ],
  },
  {
    title: "Policy",
    links: [
      {
        label: "Privacy Policy",
        href: "/policy",
        isSamePage: false,
      },
      {
        label: "Terms of service",
        href: "/terms",
        isSamePage: false,
      },
      {
        label: "App Rules",
        href: "/app-rules",
        isSamePage: false,
      },
      {
        label: "Code of Conduct",
        href: "/code-of-conduct",
        isSamePage: false,
      },
      {
        label: "Delete Account",
        href: "/delete-account",
        isSamePage: false,
      },
    ],
  },
];

type SocialEntry = {
  name: string;
  Icon: (typeof socialMediaLinks)[number]["Icon"];
  href: string;
};

const CONTACT_FALLBACK = [
  { label: "mail@skillgap.co", href: "mailto:mail@skillgap.co", isExternal: true },
  { label: "+234 90 3972 8166", href: "tel:+2349039728166", isExternal: true },
];

export default async function LandingFooter() {
  // Server-side, request-scoped secret-free settings read (D-14). Returns null
  // only on a whole read failure (network/non-2xx/unparseable) — that is the
  // ONLY case that falls back to the hardcoded constants (D-15/N1).
  const settings = await getPublicSettings();
  // Quick task 261026-k07: dashboard-managed download links (server CTAs),
  // with the shipped constants only when every settings read fails.
  const appLinks = await getAppDownloadLinks();

  // 'Read failure -> constants fallback' and 'empty value -> omit' are distinct:
  // a present-but-empty value is omitted, never restored from the constants.
  const contactRows = settings
    ? [
        ...(settings.contactEmail
          ? [
              {
                label: settings.contactEmail,
                href: `mailto:${settings.contactEmail}`,
                isExternal: true,
              },
            ]
          : []),
        ...(settings.contactPhone
          ? [
              {
                label: settings.contactPhone,
                href: `tel:${settings.contactPhone.replace(/[^\d+]/g, "")}`,
                isExternal: true,
              },
            ]
          : []),
      ]
    : CONTACT_FALLBACK;

  // Social entries keep the constant Icon + fixed order (X → Instagram →
  // LinkedIn → TikTok) but take their href from the NESTED settings.socials
  // (M3). On a whole read failure the constant hrefs are used. A cleared handle
  // is omitted, never restored (N1).
  const socialEntries = (
    settings
      ? socialMediaLinks
          .map((s) => ({
            ...s,
            href:
              settings.socials[s.name as keyof typeof settings.socials] ?? null,
          }))
          .filter((s) => Boolean(s.href))
      : socialMediaLinks
  ) as SocialEntry[];

  const showLastColumn = isAppLive || socialEntries.length > 0;

  return (
    <FooterContainer className="lg:py-14">
      <div
        className={cn(
          "grid gap-6 lg:gap-10 xl:gap-[88px] sm:grid-cols-[144px_1fr]",
          {
            "lg:grid-cols-[80px_1fr_207px]": showLastColumn,
            "lg:grid-cols-[80px_1fr]": !showLastColumn,
          },
        )}
      >
        <ScrollLink to="home">
          <Image
            src="https://res.cloudinary.com/dv3jszmrc/image/upload/v1715622187/logo_bnqezc.png"
            alt="logo"
            width={50}
            height={50}
            className="rounded-lg xl:rounded-xl lg:w-[75px]"
          />
        </ScrollLink>
        <div className="flex max-sm:flex-col sm:justify-between gap-5 lg:gap-8 xl:gap-[88px]">
          {useFulLinks.map(({ title, links }) => (
            <div key={title} className="flex flex-col gap-3 lg:gap-6 w-fit">
              <h4 className="text-black-100 text-xl lg:text-2xl font-semibold -tracking-[0.24px]">
                {title}
              </h4>
              <div className="flex flex-col gap-2 lg:gap-4">
                {links.map((item) => (
                  <p
                    key={item.label}
                    className="text-grey text-lg lg:text-xl -tracking-[0.2px]"
                  >
                    <CustomLink {...item} />
                  </p>
                ))}
              </div>
            </div>
          ))}
          {/* Contact column: settings-sourced, rendered inside the async
              component (NEW-D). */}
          <div className="flex flex-col gap-3 lg:gap-6 w-fit">
            <h4 className="text-black-100 text-xl lg:text-2xl font-semibold -tracking-[0.24px]">
              Contact
            </h4>
            <div className="flex flex-col gap-2 lg:gap-4">
              {contactRows.map((item) => (
                <p
                  key={item.label}
                  className="text-grey text-lg lg:text-xl -tracking-[0.2px]"
                >
                  <CustomLink {...item} />
                </p>
              ))}
            </div>
          </div>
        </div>
        <ShouldRender condition={showLastColumn}>
          <div className="flex flex-col-reverse sm:max-lg:flex-row-reverse lg:flex-col sm:justify-between sm:max-lg:items-center gap-3 sm:max-lg:col-span-2">
            {isAppLive && (
              <div className="flex flex-col sm:max-lg:flex-row-reverse sm:flex-1 gap-3">
                <a
                  href={appLinks?.ios ?? APP_DOWNLOAD_FALLBACKS.ios}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center text-white rounded-lg"
                >
                  <Image
                    src="https://res.cloudinary.com/dv3jszmrc/image/upload/v1715622183/app-store-download_k9qctu.png"
                    alt="App Store download"
                    width={207}
                    height={70}
                    className="max-lg:w-48 cursor-pointer"
                  />
                </a>
                <a
                  href={appLinks?.android ?? APP_DOWNLOAD_FALLBACKS.android}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center text-white rounded-lg "
                >
                  <Button className="h-16 w-full max-lg:w-48 rounded-xl bg-gray-950 hover:bg-black text-lg">
                    <Image
                      src={`/images/google-play.png`}
                      alt="Download on the playStore"
                      width={35}
                      height={35}
                    />
                    Download App
                  </Button>
                </a>
              </div>
            )}
            {socialEntries.length > 0 && (
              <div className="flex gap-4 lg:gap-6 xl:gap-8 items-center">
                {socialEntries.map(({ Icon, name, href }) => (
                  <span key={name}>
                    <a
                      href={href}
                      className="text-2xl"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="hidden">{name}</span>
                      <Icon />
                    </a>
                  </span>
                ))}
              </div>
            )}
          </div>
        </ShouldRender>
      </div>
    </FooterContainer>
  );
}
