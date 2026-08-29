import PageContainer from "@/components/Containers";
import { useUserContext } from "@/hooks/useAppContext";
import { useTheme } from "@/hooks/useThemeContext";
import { Media } from "@/services/media";
import { Router } from "@/services/router";
import { SessionUser, User } from "@/services/user";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useUser } from "@/hooks/api/queries/useUser";
import {
  Animated,
  ImageBackground,
  RefreshControl,
  StatusBar,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import NetworkImage from "@/components/tabs-ui/networkImage";
import Utilities from "@/components/tabs-ui/utilities";
import UserDetails from "@/components/tabs-ui/userDetails";
import Settings from "@/components/tabs-ui/settings";

import { usePresence } from "@/hooks/usePresence";

const Profile = () => {
  const [refreshing, setRefreshing] = useState(false);
  const scrollY = useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();

  const { theme, setTheme } = useTheme();
  const { user: contextUser, setUser } = useUserContext();
  const { data: user, refetch } = useUser();
  const presence = usePresence(user?.id ? [user.id] : []);
  const isOnline = user?.id ? presence[user.id] : false;

  const onRefresh = () => {
    setRefreshing(true);
    refetch().finally(() => setRefreshing(false));
  };

  useEffect(() => {
    if (user) {
      setUser(user);
      setTheme(user.preferences?.darkMode ?? false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      Router.replaceHistory("/(tabs)/mainApp/profile");
      refetch();
    }, [refetch])
  );

  const statusBarBackgroundColor = scrollY.interpolate({
    inputRange: [0, 80],
    outputRange: [
      "rgba(255, 255, 255, 0)",
      theme === false ? "rgba(255, 255, 255, 1)" : "#141414",
    ],
    extrapolate: "clamp",
  });

  return (
    <PageContainer backgroundColor={theme == false ? "" : "#141414"} disableTopPadding={true}>
      <StatusBar translucent={true} backgroundColor="transparent" barStyle={theme === false ? "dark-content" : "light-content"} />
      
      <Animated.View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: insets.top,
          backgroundColor: statusBarBackgroundColor,
          zIndex: 100,
        }}
      />

      <Animated.ScrollView
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: false }
        )}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <ImageBackground
          defaultSource={require("@/assets/images/profile-bg.png")}
          source={{
            uri: Media.GetCoverImageUris(user?.backgroundImage).original,
          }}
          style={{
            height: 180,
            width: "100%",
          }}
        >
          <View
            style={{
              position: "absolute",
              top: 120,
              left: "50%",
              transform: [{ translateX: -60 }],
              zIndex: 10,
            }}
          >
            <NetworkImage
              loadingUri={require("@/assets/images/profile-img.png")}
              uri={Media.GetProfileImageUris(user?.image).original || require("@/assets/images/profile-img.png")}
              style={{
                height: 120,
                width: 120,
                borderRadius: 60,
                borderWidth: 2,
                borderColor: "white",
              }}
            />
            {isOnline && (
              <View 
                style={{
                  position: 'absolute',
                  bottom: 5,
                  right: 10,
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  backgroundColor: '#10B981',
                  borderWidth: 3,
                  borderColor: 'white',
                }}
              />
            )}
          </View>
        </ImageBackground>

        <View
          style={{
            paddingHorizontal: 16,
            paddingTop: 24,
            marginTop: 16,
            zIndex: -10,
          }}
        >
          <UserDetails />

          <Utilities />

          <Settings />
        </View>
      </Animated.ScrollView>
    </PageContainer>
  );
};

export default Profile;
