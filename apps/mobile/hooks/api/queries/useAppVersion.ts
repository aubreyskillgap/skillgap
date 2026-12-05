import { useQuery } from "@tanstack/react-query";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform } from "react-native";
import { AppVersion } from "@/services/appVersion";
import { queryKeys } from "../keys";

/**
 * Update prompts only make sense in a production release build.
 *
 * `expo-constants` reports `Bare` for every non-Expo-Go build unless
 * `expo-updates` supplies the `Standalone`/`StoreClient` binding (it is not
 * installed here), so `Standalone` is unreachable. Gate on release mode:
 * web and Expo Go are excluded, and `__DEV__` excludes dev-client/dev builds.
 */
export const shouldCheckAppVersion = (): boolean => {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return false;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    return false;
  }
  return !__DEV__;
};

/**
 * Release-policy query.
 *
 * `refetchOnMount: 'always'` re-evaluates on every cold launch. `staleTime`
 * (24h) is measured from the last SUCCESSFUL data update, so once a check
 * succeeds, focus-triggered (foreground) refetches happen at most once per 24h.
 * While no successful response exists the query stays stale and each foreground
 * retries — an intentional fail-open retry, not a cached failure. The throttle
 * never has to suppress a below-minimum block because that decision is derived
 * from `data` on every render, and cold launch always refetches.
 */
export const useAppVersion = () =>
  useQuery({
    queryKey: queryKeys.app.version,
    queryFn: AppVersion.get,
    enabled: shouldCheckAppVersion(),
    staleTime: 24 * 60 * 60 * 1000,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    retry: 1,
  });
