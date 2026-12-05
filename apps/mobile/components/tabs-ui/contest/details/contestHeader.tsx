import React from "react";
import {
  Animated,
  TouchableOpacity,
  Text,
  View,
} from "react-native";
import { ChevronLeftIcon, ShareIcon } from "react-native-heroicons/outline";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Media } from "@/services/media";
import { IContest, isShareable, shareContest } from "@/services/contest";

interface ContestHeaderProps {
  contest: IContest;
  theme: boolean | null;
  headerHeight: Animated.AnimatedInterpolation<number>;
  imageOpacity: Animated.AnimatedInterpolation<number>;
  stickyOpacity: Animated.AnimatedInterpolation<number>;
  HEADER_MIN_HEIGHT: number;
  navigateBack: () => void;
}

export const ContestHeader: React.FC<ContestHeaderProps> = ({
  contest,
  theme,
  headerHeight,
  imageOpacity,
  stickyOpacity,
  HEADER_MIN_HEIGHT,
  navigateBack,
}) => {
  return (
    <>
      <Animated.View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: headerHeight,
          zIndex: 1,
          backgroundColor: theme === false ? "#FAFAFA" : "#141414",
          overflow: "hidden",
        }}
      >
        <Animated.View style={{ opacity: imageOpacity, flex: 1 }}>
          <NetworkImage
            loadingUri={require("@/assets/images/icon.png")}
            uri={Media.GetCategoryImageUris(contest.category?.image).original}
            style={{ width: "100%", height: "100%" }}
            resizeMode="cover"
          />
        </Animated.View>
      </Animated.View>


      {/* Persistent Back Button (Visible even when header is transparent) */}
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: HEADER_MIN_HEIGHT,
          zIndex: 110, // Above everything
          flexDirection: "row",
          alignItems: "flex-end",
          justifyContent: "space-between",
          // paddingBottom: 5,
          paddingHorizontal: 20,
          pointerEvents: "box-none", // Let touches pass through to ScrollView if not on the button
        }}
      >
        <TouchableOpacity
          onPress={navigateBack}
          style={{
            backgroundColor: theme === false ? "rgba(255, 255, 255, 0.8)" : "#1D1F20",
            width: 40,
            height: 40,
            borderRadius: 20,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <ChevronLeftIcon size={24} color={theme === false ? "#000" : "#fff"} />
        </TouchableOpacity>

        {/* D-04/D-05/E9: details share button for non-terminal contests only.
            Mirrors the back button geometry; hitSlop guarantees a 44×44 target. */}
        {isShareable(contest) && (
          <TouchableOpacity
            onPress={() => shareContest(contest)}
            hitSlop={{ top: 2, bottom: 2, left: 2, right: 2 }}
            accessibilityRole="button"
            accessibilityLabel="Share this contest"
            style={{
              backgroundColor: theme === false ? "rgba(255, 255, 255, 0.8)" : "#1D1F20",
              width: 40,
              height: 40,
              borderRadius: 20,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <ShareIcon size={22} color="#1D9BF0" />
          </TouchableOpacity>
        )}
      </View>

      <Animated.View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: HEADER_MIN_HEIGHT,
          zIndex: 30,
          backgroundColor: theme === false ? "#ffffff" : "#1D1F20",
          opacity: stickyOpacity,
          flexDirection: "row",
          alignItems: "flex-end",
          paddingBottom: 8,
          paddingHorizontal: 20,
          borderBottomWidth: 1,
          borderBottomColor: theme === false ? "#EEE" : "#333",
        }}
      >
        {/* Empty space for the persistent button's width */}
        <View style={{ width: 40 }} />

        <View style={{ flex: 1, alignItems: "center", marginRight: 40 }}>
          <Text
            style={{
              color: theme === false ? "#000" : "#ffffff",
              fontSize: 16,
              fontWeight: "700",
            }}
          >
            {contest.category?.name}
          </Text>
        </View>
      </Animated.View>
    </>
  );
};
