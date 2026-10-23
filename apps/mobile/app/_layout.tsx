import { Stack, usePathname } from "expo-router";
import "react-native-reanimated";

import { SessionUser } from "@/services/user";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import Toast from "react-native-toast-message";
import CustomToast from "@/components/tabs-ui/customToast";
import SplashScreen from "./(tabs)/splashScreen";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { User } from "@/services/user";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { useMutation } from "@tanstack/react-query";
import { AppContextProvider, useUserContext } from "@/hooks/useAppContext";
import { ThemeContextProvider } from "@/hooks/useThemeContext";
import { MaintenanceScreen } from "@/components/maintenance";
import { RegionBlockScreen } from "@/components/region-block";
import { ChatProvider } from "@/components/chat/ChatProvider";
import { Router } from "@/services/router";
import { CHAT_ROUTE_BASE } from "@/services/chat";
import { SessionStore } from "@/services/sessionStore";
import { Logger } from "@/services/logger";
import { PendingDeepLink, usePendingDeepLink } from "@/services/pendingDeepLink";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const toastConfig = {
  success: (props: any) => <CustomToast {...props} />,
  error: (props: any) => <CustomToast {...props} />,
  info: (props: any) => <CustomToast {...props} />,
  warning: (props: any) => <CustomToast {...props} />,
};

export default function RootLayout() {
  return (
    <AppContextProvider>
      <ThemeContextProvider>
        <ChatProvider>
          <RootLayoutContent />
          <Toast config={toastConfig} />
        </ChatProvider>
      </ThemeContextProvider>
    </AppContextProvider>
  );
}

function RootLayoutContent() {
  const { isMaintenance, isRegionBlocked, user } = useUserContext();
  const pathname = usePathname();
  const pendingContestId = usePendingDeepLink((s) => s.contestId);
  const [one, setOne] = useState<number>(4);
  const [appKey, setAppKey] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setOne(0);
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  const { mutate: updatePushToken } = useMutation({
    mutationFn: async (token: string) => {
      // Persist so logout can remove this device's token (D-20), and send the
      // platform so PushToken records ios/android/web/unknown (D-18/D-19).
      await SessionStore.setDevicePushToken(token);
      return User.updatePushToken(token, Platform.OS);
    },
    onError: (error) => console.log("Failed to update push token via RQ", error),
  });

  useEffect(() => {
    if (user && one === 0) {
      registerForPushNotificationsAsync()
        .then((token) => {
          if (token) {
            updatePushToken(token);
          }
        })
        .catch((error) => console.log("Error registering generic push push token", error));
    }
  }, [user, one, updatePushToken]);

  // Push deep-link observer: a tapped chat push routes to the conversation.
  // The server emits `data.url = '/(tabs)/mainApp/chat/<senderId>'` (04-04) —
  // the same base the in-app CTA builds via chatRoute() (04-05). Gate on
  // CHAT_ROUTE_BASE so an unexpected/foreign deep-link is not routed blindly.
  useEffect(() => {
    const handleResponse = (response: Notifications.NotificationResponse | null) => {
      const url = response?.notification?.request?.content?.data?.url;
      if (typeof url === "string" && url.startsWith(`${CHAT_ROUTE_BASE}/`)) {
        Router.push(url);
      }
    };

    let mounted = true;
    const getLast = (
      Notifications as unknown as {
        getLastNotificationResponseAsync?: () => Promise<Notifications.NotificationResponse | null>;
      }
    ).getLastNotificationResponseAsync;
    if (typeof getLast === "function") {
      getLast()
        .then((response) => {
          if (mounted && response) handleResponse(response);
        })
        .catch(() => {
          /* ignore: no prior response */
        });
    }

    const subscription =
      Notifications.addNotificationResponseReceivedListener(handleResponse);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  // SHARE-02 / D-02 (login-then-continue) consume effect.
  //
  // POSITIVE readiness gate (M4 + NEW-C + NEW-E) — NOT a per-screen exclusion
  // list. The pending contest id is consumed only when BOTH hold:
  //   (a) the async user load has settled and `user` is present (the value
  //       derives from the async `useUser()` query — `hooks/useAppContext.tsx`
  //       — so a transient `undefined`/loading state is NOT ready); and
  //   (b) the current route is outside the WHOLE `/auth` group. `usePathname()`
  //       returns the group-stripped path (`/auth/login`, `/auth/createPin`,
  //       `/auth/preferredGames`, `/auth/sign-up`, …), so `!startsWith('/auth/')`
  //       covers the `/auth/login` redirect window and every onboarding screen —
  //       it cannot fire mid-login or mid-onboarding. The group-prefixed
  //       `/(tabs)/auth/...` form is never what `usePathname()` returns and must
  //       not be matched. This predicate never references `user.pin` /
  //       `user.preferredCategories` (absent from the `/users/me` shape).
  useEffect(() => {
    if (!user) return;
    if (pathname.startsWith("/auth/")) return;
    if (!pendingContestId) return;

    const id = PendingDeepLink.consume();
    if (id) {
      Router.push(
        `/(tabs)/components/contest/myContestDetails?contestId=${id}`,
      );
    }
  }, [user, pathname, pendingContestId]);

  if (isRegionBlocked) {
    return <RegionBlockScreen />;
  }

  if (isMaintenance) {
    return <MaintenanceScreen />;
  }

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: one !== 0 ? "transparent" : "#000" }} key={appKey}>
        {one != 0 ? (
          <SplashScreen />
        ) : (
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="+not-found" />
          </Stack>
        )}
      </View>
    </SafeAreaProvider>
  );
}

async function registerForPushNotificationsAsync() {
  // Expo Go on Android cannot receive remote push (SDK 53+) and, when it does,
  // registers a token for the Expo Go app (`host.exp.exponent`) instead of this
  // app. Those notifications bypass the app's `default` channel and the
  // development-build richContent image handling. Register only from a
  // development/standalone build.
  if (
    Platform.OS === 'android' &&
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient
  ) {
    Logger.info(
      'Push notifications require a development build — skipping Expo Go token registration.'
    );
    return null;
  }

  let token;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF231F7C',
    });
  }

  if (Device.isDevice) {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      return null;
    }
    
    try {
      token = (await Notifications.getExpoPushTokenAsync({
        projectId: Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId,
      })).data;
    } catch (e) {
      // Do not persist the caught error as if it were a device token — leaving
      // `token` unset keeps a bogus value out of SessionStore and the API (WR-07).
      Logger.error("Failed to obtain Expo push token", e);
      token = undefined;
    }
  }

  return token;
}
