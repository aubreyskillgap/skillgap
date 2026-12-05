/**
 * Single source of truth for the API origin used by the website.
 *
 * `NEXT_PUBLIC_API_BASE_URL` is a build-time value: Next.js inlines it into the
 * shipped JavaScript, so staging and production must be built separately. They
 * are — `.github/workflows/ci.yml` passes the environment-specific URL per
 * branch, and each compose file sets it at runtime as well.
 *
 * There is deliberately NO production fallback: a missing value throws instead
 * of silently pointing a staging deployment at production.
 */
const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

if (!RAW_API_BASE_URL) {
  throw new Error(
    'NEXT_PUBLIC_API_BASE_URL is required. Set it at build time ' +
      '(staging: http://76.13.252.153:3501/api/v1, ' +
      'production: https://api.skillgap.co/api/v1).',
  );
}

/** API base URL without a trailing slash. */
export const API_BASE_URL = RAW_API_BASE_URL.replace(/\/+$/, '');
