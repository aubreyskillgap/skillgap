import { revalidateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";

import { API_ENDPOINTS } from "@/lib/api/endpoints";
import { PUBLIC_SETTINGS_CACHE_TAG } from "@/lib/api/server";

/**
 * Purges the tagged server-side cache behind the marketing contact surfaces
 * (landing footer + privacy policy).
 *
 * Why this exists: `getPublicSettings()` is time-cached (`revalidate: 300`), so
 * without an explicit purge the footer/policy keep rendering the pre-save
 * contact details for up to five minutes — the admin sees fresh values in the
 * dashboard while the public pages stay stale until a hard refresh. The save
 * mutation calls this endpoint after a successful PUT.
 *
 * Authorization: the caller's own access token is forwarded to the API's
 * admin-only settings read (`GET /system-settings`, guarded by
 * `manage settings`). A 2xx there means the caller is allowed to purge; we
 * never return or inspect the payload (it contains decrypted credentials).
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "https://api.skillgap.co/api/v1";

function getToken(request: NextRequest): string | null {
  const header = request.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim() || null;
  }
  // Fallback: TokenStorage mirrors the access token into this cookie so the
  // middleware can read it. Users signed in before the cookie existed only have
  // localStorage, hence the header is preferred.
  return request.cookies.get("skillgap_access_token")?.value ?? null;
}

export async function POST(request: NextRequest) {
  const token = getToken(request);
  if (!token) {
    return NextResponse.json(
      { message: "Missing access token" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const authRes = await fetch(`${API_BASE_URL}${API_ENDPOINTS.SYSTEM_SETTINGS.GET}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });

    if (!authRes.ok) {
      return NextResponse.json(
        { message: "Not allowed to revalidate public settings" },
        {
          status: authRes.status === 401 ? 401 : 403,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }
  } catch {
    return NextResponse.json(
      { message: "Could not verify the caller" },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }

  // `expire: 0` (seconds) = immediate expiry rather than stale-while-revalidate,
  // so the very next render fetches the new values instead of serving the stale
  // copy once. This also avoids the deprecated single-argument form.
  revalidateTag(PUBLIC_SETTINGS_CACHE_TAG, { expire: 0 });

  return NextResponse.json(
    { revalidated: true, tag: PUBLIC_SETTINGS_CACHE_TAG, now: Date.now() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
