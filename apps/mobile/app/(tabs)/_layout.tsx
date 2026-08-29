import { Tabs } from "expo-router";
import React, { useEffect } from "react";

import { HapticTab } from "@/components/HapticTab";
import { IconSymbol } from "@/components/ui/IconSymbol";
import TabBarBackground from "@/components/ui/TabBarBackground";
import { Colors } from "@/constants/Colors";
import { AppContextProvider } from "@/hooks/useAppContext";
import { ThemeContextProvider } from "@/hooks/useThemeContext";
import { Router } from "@/services/router";
import { BackHandler } from "react-native";
import UserProfileModal from "@/components/tabs-ui/UserProfileModal";

export default function TabLayout() {
  // Theme is managed by ThemeContextProvider and components
  useEffect(() => {
    const onBackPress = () => {
      // If we have history, let our custom Router handle it and block default exit
      const currentHistory = Router.getHistory();
      if (currentHistory.length > 0) {
        Router.back();
        return true;
      }
      // If no history, return false to let default behavior (exit/close) happen
      return false;
    };

    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      onBackPress
    );
    return () => subscription.remove();
  }, []);


  return (
    <AppContextProvider>
      <ThemeContextProvider>
          <Tabs
            screenOptions={{
              tabBarActiveTintColor:
                Colors["light"].tint,
              headerShown: false,
              tabBarButton: HapticTab,
              tabBarBackground: TabBarBackground,
              tabBarStyle: {
                display: "none",
              },
            }}
          >
            <Tabs.Screen
              name="index"
              options={{
                title: "Home",
                tabBarIcon: ({ color }) => (
                  <IconSymbol size={28} name="house.fill" color={color} />
                ),
              }}
            />
          </Tabs>
          <UserProfileModal />
      </ThemeContextProvider>
    </AppContextProvider>
  );
}
