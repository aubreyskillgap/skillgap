/**
 * Shared social-link helpers.
 *
 * A stored social value may be either a bare handle ("@skillgap", "skillgap")
 * or an absolute URL. Both forms are normalized to an explicit platform URL, and
 * absolute URLs are only accepted when their host belongs to that platform so a
 * profile owner cannot point a labelled social icon at an arbitrary external
 * site (open-redirect/phishing).
 */

export type SocialType =
  | "twitter"
  | "instagram"
  | "tikTok"
  | "youtube"
  | "facebook";

/** Hosts a platform icon is allowed to open, per social type (WR-06). */
export const SOCIAL_ALLOWED_HOSTS: Record<SocialType, string[]> = {
  twitter: ["twitter.com", "x.com"],
  instagram: ["instagram.com"],
  tikTok: ["tiktok.com"],
  youtube: ["youtube.com", "youtu.be"],
  facebook: ["facebook.com"],
};

/**
 * Normalize a stored social handle to an explicit platform URL before opening.
 * Returns null for an empty or disallowed handle so nothing is opened.
 */
export const normalizeSocialUrl = (
  type: SocialType,
  handle: string | null | undefined,
): string | null => {
  const trimmed = handle?.trim();
  if (!trimmed) return null;

  const absolute = trimmed.match(/^https?:\/\/([^/?#]+)/i);
  if (absolute) {
    const host = absolute[1]
      .replace(/^.*@/, "") // drop any userinfo
      .split(":")[0] // drop any port
      .replace(/^www\./i, "")
      .toLowerCase();
    return SOCIAL_ALLOWED_HOSTS[type].includes(host) ? trimmed : null;
  }

  const username = trimmed.replace(/^@/, "");
  switch (type) {
    case "twitter":
      return `https://twitter.com/${username}`;
    case "instagram":
      return `https://instagram.com/${username}`;
    case "facebook":
      return `https://facebook.com/${username}`;
    case "tikTok":
      return `https://www.tiktok.com/@${username}`;
    case "youtube":
      return `https://www.youtube.com/@${username}`;
    default:
      return null;
  }
};
