import { Tabs } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";

import { HapticTab } from "@/components/HapticTab";
import TabBarBackground from "@/components/ui/TabBarBackground";
import { useUserContext } from "@/hooks/useAppContext";
import { useTheme } from "@/hooks/useThemeContext";
import { AuthSession } from "@/services/authSession";
import { Logger } from "@/services/logger";
import { Router } from "@/services/router";
import { useFocusEffect } from "@react-navigation/native";
import { useUser } from "@/hooks/api/queries/useUser";
import * as NavigationBar from "expo-navigation-bar";
import { BackHandler, Image, Platform, StatusBar, View } from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import Arena from "../../../assets/icons/arena.png";
import Home from "../../../assets/icons/home.png";
import Notification from "../../../assets/icons/notification.png";
import OnArena from "../../../assets/icons/onArena.png";
import OnHome from "../../../assets/icons/onHome.png";
import OnNotification from "../../../assets/icons/onNotification.png";
import OnWallet from "../../../assets/icons/onWallet.png";
import Wallet from "../../../assets/icons/wallet.png";
import { FontAwesome5 } from "@expo/vector-icons";
import SplashScreen from "../splashScreen";

export default function MainAppTabLayout() {
  const [isLoading, setIsLoading] = useState(true);
  const { theme, setTheme } = useTheme();
  const { user: contextUser, setUser } = useUserContext();
  const insets = useSafeAreaInsets();
  const { data: user, isLoading: isUserLoading, refetch, error } = useUser();

  useEffect(() => {
    (async () => {
      // Make sure the nav bar is drawing a solid background behind content
      await NavigationBar.setBehaviorAsync("inset-swipe"); // or "inset-touch"
      await NavigationBar.setPositionAsync("absolute");
      await NavigationBar.setVisibilityAsync("visible");

      // Now set color + icon style
      await NavigationBar.setBackgroundColorAsync("transparent");
      await NavigationBar.setButtonStyleAsync(
        theme === false ? "dark" : "light",
      ); // "dark" if you switch to a light background
    })();
  }, [theme]);
  useEffect(() => {
    if (user) {
      setTheme(user.preferences?.darkMode ?? false);
      setUser(user);
    }
  }, [user]);

  useEffect(() => {
    if (error) {
      Logger.info("Failed to load user, redirecting to login");
      Router.push("/(tabs)/auth/login");
    }
  }, [error]);

  // useFocusEffect(
  //   useCallback(() => {
  //     const onBackPress = () => {
  //       Router.back();
  //       return true;
  //     };

  //     const subscription = BackHandler.addEventListener(
  //       "hardwareBackPress",
  //       onBackPress
  //     );

  //     return () => subscription.remove();
  //   }, [refetch])
  // );

  return isUserLoading ? (
    <SplashScreen />
  ) : (
    <>
      <View
        style={{
          flex: 1,
          backgroundColor: theme === false ? "#fff" : "#141414",
        }}
      >
        <Tabs
          screenOptions={{
            tabBarActiveTintColor: "#1D9BF0",
            headerShown: false,
            tabBarButton: HapticTab,
            tabBarBackground: TabBarBackground,
            tabBarHideOnKeyboard: true,
            tabBarStyle: {
              height: 65 + insets.bottom,
              paddingBottom: insets.bottom,
              paddingTop: 5,
              boxShadow: theme ? "0 0 0px #141414" : "0 0 5px #338AF3A3",
              borderTopWidth: 1,
              borderTopColor: theme ? "#141414" : "#fff",
              backgroundColor: theme ? "#141414" : "#fff",
            },
          }}
        >
          <Tabs.Screen
            name="index"
            options={{
              title: "Home",
              tabBarIcon: ({ color, focused }) => (
                <Image
                  source={focused ? OnHome : Home}
                  style={{ width: 25, height: 25 }}
                  resizeMode="contain"
                />
              ),
            }}
          />
          <Tabs.Screen
            name="arena"
            options={{
              title: "Arena",
              tabBarIcon: ({ color, focused }) => (
                <Image
                  source={focused ? OnArena : Arena}
                  style={{ width: 25, height: 25 }}
                  resizeMode="contain"
                />
              ),
            }}
          />
          <Tabs.Screen
            name="notification"
            options={{
              title: "Notification",
              tabBarIcon: ({ color, focused }) => (
                <View>
                  <Image
                    source={focused ? OnNotification : Notification}
                    style={{ width: 25, height: 25 }}
                    resizeMode="contain"
                  />
                  {user?.notification ? (
                    <View
                      style={{
                        borderWidth: 1,
                        borderColor: "red",
                        borderRadius: 100,
                        width: 10,
                        height: 10,
                        backgroundColor: "red",
                        position: "absolute",
                        left: 20,
                      }}
                    ></View>
                  ) : null}
                </View>
              ),
            }}
          />
          <Tabs.Screen
            name="wallet"
            options={{
              title: "Wallet",
              tabBarIcon: ({ color, focused }) => (
                <Image
                  source={focused ? OnWallet : Wallet}
                  style={{ width: 25, height: 25 }}
                  resizeMode="contain"
                />
              ),
            }}
          />
          <Tabs.Screen
            name="profile"
            options={{
              title: "Profile",
              tabBarIcon: ({ color, focused }) => (
                <FontAwesome5
                  name={focused ? "user-alt" : "user"}
                  size={24}
                  color={focused ? "#1D9BF0" : color}
                />
              ),
            }}
          />
          <Tabs.Screen
            name="all-transactions"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="players"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="transfer"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="chats"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="chat/[userId]"
            options={{
              href: null,
            }}
          />
        </Tabs>
        <StatusBar
          backgroundColor={theme === false ? "#FAFAFA" : "#0A0A0A"}
          barStyle={theme === false ? "dark-content" : "light-content"}
        />
      </View>
    </>
  );
}
