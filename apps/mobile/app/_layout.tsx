import { Stack } from "expo-router";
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
import Constants from "expo-constants";
import { useMutation } from "@tanstack/react-query";
import { AppContextProvider, useUserContext } from "@/hooks/useAppContext";
import { MaintenanceScreen } from "@/components/maintenance";
import { ChatProvider } from "@/components/chat/ChatProvider";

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
      <ChatProvider>
        <RootLayoutContent />
        <Toast config={toastConfig} />
      </ChatProvider>
    </AppContextProvider>
  );
}

function RootLayoutContent() {
  const { isMaintenance, user } = useUserContext();
  const [one, setOne] = useState<number>(4);
  const [appKey, setAppKey] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setOne(0);
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  const { mutate: updatePushToken } = useMutation({
    mutationFn: (token: string) => User.updatePushToken(token),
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
      token = `${e}`;
    }
  }

  return token;
}
