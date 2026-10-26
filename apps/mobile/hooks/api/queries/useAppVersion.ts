import { useQuery } from "@tanstack/react-query";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform } from "react-native";
import { AppVersion } from "@/services/appVersion";
import { queryKeys } from "../keys";

/**
 * Update prompts only make sense in a standalone/release build.
 * `StoreClient` is Expo Go and `Bare` is a dev-client build; neither has a
 * store-tracked `expo.version`, so only `Standalone` opts in. Web has no
 * store destination.
 */
export const shouldCheckAppVersion = (): boolean => {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return false;
  return Constants.executionEnvironment === ExecutionEnvironment.Standalone;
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
