import Constants from "expo-constants";
import { API } from "./api";
import { Logger } from "./logger";

export interface IAppVersionInfo {
  latestVersion: string | null;
  minimumVersion: string | null;
  updateUrls: { ios: string | null; android: string | null };
}

type ApiEnvelope =
  | { success?: boolean; data?: unknown }
  | null
  | undefined;

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

/**
 * Release-metadata client.
 *
 * `get` throws (rather than resolving `null`) on a network/HTTP failure or a
 * malformed envelope so TanStack Query keeps the last successfully validated
 * policy across a failed refetch — an already-visible forced block never loses
 * its `updateUrl`. A query that has never succeeded stays `undefined`, which is
 * the fail-open state (no prompt).
 *
 * The request opts out of maintenance tracking: `/app/version` is
 * maintenance-exempt, so a 200 there must not clear the maintenance gate.
 */
export class AppVersion {
  static get = async (): Promise<IAppVersionInfo> => {
    let response: ApiEnvelope;
    try {
      response = await API.GET("/app/version", { trackMaintenance: false });
    } catch (error) {
      Logger.error("App version check failed", error);
      throw error;
    }

    if (
      response?.success !== true ||
      !response.data ||
      typeof response.data !== "object"
    ) {
      Logger.error("App version check failed — malformed response envelope");
      throw new Error("Malformed app version response");
    }

    const data = response.data as Record<string, unknown>;
    const rawUrls =
      typeof data.updateUrls === "object" && data.updateUrls !== null
        ? (data.updateUrls as Record<string, unknown>)
        : {};

    return {
      latestVersion: asNullableString(data.latestVersion),
      minimumVersion: asNullableString(data.minimumVersion),
      updateUrls: {
        ios: asNullableString(rawUrls.ios),
        android: asNullableString(rawUrls.android),
      },
    };
  };
}

/**
 * Numeric-segment version compare. Returns 1 when `a > b`, -1 when `a < b`,
 * and 0 when they are equal or either value is missing/unparseable (fail open).
 * Missing segments default to 0 and `-prerelease`/`+build` suffixes are
 * ignored, so `1.10.0 > 1.9.0` and `1.0 === 1.0.0`.
 */
export function compareVersions(
  a?: string | null,
  b?: string | null
): number {
  if (!a || !b) return 0;

  const parse = (value: string): number[] | null => {
    const core = value
      .trim()
      .replace(/^v/i, "")
      .split(/[+-]/)[0];
    if (!/^\d+(\.\d+)*$/.test(core)) return null;
    return core.split(".").map((part) => Number.parseInt(part, 10));
  };

  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) return 0;

  const length = Math.max(pa.length, pb.length);
  for (let i = 0; i < length; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

/** The running store-visible marketing version, or null when unavailable. */
export function getCurrentAppVersion(): string | null {
  const version = Constants.expoConfig?.version;
  return typeof version === "string" && version.trim().length > 0
    ? version.trim()
    : null;
}
