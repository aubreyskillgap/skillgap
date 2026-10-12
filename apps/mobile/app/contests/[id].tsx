import { Redirect, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import SplashScreen from "../(tabs)/splashScreen";
import { AuthSession } from "@/services/authSession";
import { PendingDeepLink } from "@/services/pendingDeepLink";

/**
 * SHARE-02 / D-02: deep-link intake for `skillgap://contests/<id>` and
 * `https://skillgap.co/contests/<id>`.
 *
 * This route lives OUTSIDE `(tabs)`, so a cold start lands here before any tab
 * screen has run `AuthSession.loadState()`. Tokens load asynchronously from
 * AsyncStorage, so evaluating auth synchronously would see
 * `isAuthenticated() === false` and bounce an already-authenticated user to
 * login (review M4). The gate therefore awaits `loadState()` (rendering the
 * splash until resolved) before deciding.
 *
 * Authenticated → the existing contest detail route.
 * Unauthenticated → persist the pending id and route through login; the
 * `_layout.tsx` consume effect continues to the contest after auth + onboarding.
 */
export default function ContestDeepLinkGate() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    AuthSession.loadState()
      .catch(() => {
        /* fall through to unauthenticated */
      })
      .finally(() => {
        if (mounted) setIsReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const isAuthenticated = isReady && AuthSession.isAuthenticated();

  useEffect(() => {
    if (isReady && id && !AuthSession.isAuthenticated()) {
      PendingDeepLink.set(id);
    }
  }, [isReady, id]);

  if (!id) {
    return <Redirect href="/(tabs)" />;
  }

  if (!isReady) {
    return <SplashScreen />;
  }

  if (isAuthenticated) {
    return (
      <Redirect
        href={`/(tabs)/components/contest/myContestDetails?contestId=${id}`}
      />
    );
  }

  return <Redirect href="/(tabs)/auth/login" />;
}
