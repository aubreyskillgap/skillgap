import { LinearGradient } from "expo-linear-gradient";
import { heightPercentageToDP as hp } from "react-native-responsive-screen";
import React, { memo, useEffect, useRef, useState } from "react";
import type { DimensionValue, StyleProp } from "react-native";
import {
  Animated,
  Easing,
  FlatList,
  StyleSheet,
  View,
  ViewStyle,
  Text,
} from "react-native";

type ShimmerProps = {
  style?: StyleProp<ViewStyle>;
  dark?: boolean;
  radius?: number;
};

export const Shimmer = memo(({ style, dark = false, radius = 8 }: ShimmerProps) => {
  const [width, setWidth] = useState(0);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.timing(anim, {
        toValue: 1,
        duration: 1300,
        easing: Easing.inOut(Easing.linear),
        useNativeDriver: true,
      })
    ).start();
  }, [anim]);

  const gradientWidth = 160;
  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [-gradientWidth, (width || 300) + gradientWidth],
  });

  const base = dark ? "#262626" : "#E7E7E7";
  return (
    <View
      style={[
        { backgroundColor: base, overflow: "hidden", borderRadius: radius },
        style,
      ]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      pointerEvents="none"
    >
      <Animated.View
        style={[StyleSheet.absoluteFillObject, { transform: [{ translateX }] }]}
      >
        <LinearGradient
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          colors={[
            "rgba(255,255,255,0)",
            dark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.45)",
            "rgba(255,255,255,0)",
          ]}
          style={{ width: gradientWidth, height: "100%" }}
        />
      </Animated.View>
    </View>
  );
});

type CardProps = {
  dark?: boolean;
  width?: DimensionValue; // <- use RN’s DimensionValue
  height?: DimensionValue; // <- same here
  radius?: number;
  containerStyle?: StyleProp<ViewStyle>;
};

export const YouTubeSkeletonCard = memo(
  ({
    dark = false,
    width = "100%",
    height = 200,
    radius = 10,
    containerStyle,
  }: CardProps) => {
    return (
      <View style={[styles.card, containerStyle]}>
        <Shimmer dark={dark} style={{ width, height, borderRadius: radius }} />
      </View>
    );
  }
);

type ListProps = {
  count?: number;
  dark?: boolean;
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  cardStyle?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  listDirection?: boolean;
};

export const YouTubeSkeletonList = ({
  count = 6,
  dark = false,
  width = "100%",
  height = 200,
  radius = 10,
  cardStyle,
  contentContainerStyle,
  listDirection,
}: ListProps) => {
  const data = Array.from({ length: count }, (_, i) => i);
  return (
    <FlatList
      horizontal={listDirection}
      data={data}
      keyExtractor={(i) => `yt-skel-${i}`}
      renderItem={() => (
        <YouTubeSkeletonCard
          dark={dark}
          width={width}
          height={height}
          radius={radius}
          containerStyle={cardStyle}
        />
      )}
      contentContainerStyle={[{}, contentContainerStyle]}
      showsVerticalScrollIndicator={false}
    />
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    overflow: "hidden",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 10,
  },
});

export const ContestDetailsSkeleton = ({ dark = false }: { dark?: boolean }) => {
  const bgColor = dark ? "#1D1F20" : "#ffffff";
  const borderColor = dark ? "#27292B" : "#E7F4FD";
  const rowBgColor = dark ? "#27292B" : "#ffffff";

  return (
    <View style={{ flex: 1, width: "100%" }}>
      {/* Header Banner */}
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: hp("30%"), zIndex: 1 }}>
        <Shimmer dark={dark} radius={0} style={{ width: "100%", height: "100%" }} />
      </View>

      <View style={{ marginTop: hp("30%"), zIndex: 5, width: "100%", alignItems: "center" }}>
        {/* Match Card */}
        <View style={{ 
          backgroundColor: bgColor, 
          width: "90%", 
          marginTop: -45, 
          paddingBottom: 20, 
          borderRadius: 8, 
          borderWidth: 1, 
          borderColor,
          alignItems: "center" 
        }}>
          {/* Top badges row */}
          <View style={{ width: "100%", flexDirection: "row", padding: 16, gap: 8, backgroundColor: rowBgColor, borderTopLeftRadius: 8, borderTopRightRadius: 8 }}>
            <Shimmer dark={dark} style={{ width: 50, height: 20, borderRadius: 6 }} />
            <View style={{ flex: 1, alignItems: "center" }} />
            <Shimmer dark={dark} style={{ width: 60, height: 20, borderRadius: 6 }} />
          </View>

          {/* Avatars */}
          <View style={{ flexDirection: "row", justifyContent: "space-evenly", width: "100%", alignItems: "center", marginTop: 16 }}>
            {/* Host */}
            <View style={{ alignItems: "center" }}>
              <Shimmer dark={dark} style={{ width: 66, height: 66, borderRadius: 33 }} />
              <Shimmer dark={dark} style={{ width: 80, height: 16, borderRadius: 4, marginTop: 10 }} />
              <Shimmer dark={dark} style={{ width: 60, height: 24, borderRadius: 6, marginTop: 8 }} />
            </View>
            
            <Shimmer dark={dark} style={{ width: 30, height: 30, borderRadius: 15 }} />

            {/* Opponent */}
            <View style={{ alignItems: "center" }}>
              <Shimmer dark={dark} style={{ width: 66, height: 66, borderRadius: 33 }} />
              <Shimmer dark={dark} style={{ width: 80, height: 16, borderRadius: 4, marginTop: 10 }} />
              <Shimmer dark={dark} style={{ width: 60, height: 24, borderRadius: 6, marginTop: 8 }} />
            </View>
          </View>
        </View>

        {/* Contest Details Info Table */}
        <View style={{ 
          backgroundColor: bgColor, 
          width: "90%", 
          borderRadius: 12, 
          padding: 16, 
          borderWidth: 1, 
          borderColor,
          marginTop: 15 
        }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 16 }}>
             <Shimmer dark={dark} style={{ width: 120, height: 24, borderRadius: 4 }} />
             <Shimmer dark={dark} style={{ width: 60, height: 20, borderRadius: 6 }} />
          </View>

          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 12 }}>
            <Shimmer dark={dark} style={{ width: 80, height: 16, borderRadius: 4 }} />
            <Shimmer dark={dark} style={{ width: 140, height: 16, borderRadius: 4 }} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 12 }}>
            <Shimmer dark={dark} style={{ width: 100, height: 16, borderRadius: 4 }} />
            <Shimmer dark={dark} style={{ width: 120, height: 16, borderRadius: 4 }} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 12 }}>
            <Shimmer dark={dark} style={{ width: 90, height: 16, borderRadius: 4 }} />
            <Shimmer dark={dark} style={{ width: 110, height: 16, borderRadius: 4 }} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 12 }}>
            <Shimmer dark={dark} style={{ width: 110, height: 16, borderRadius: 4 }} />
            <Shimmer dark={dark} style={{ width: 80, height: 16, borderRadius: 4 }} />
          </View>
        </View>

        {/* Warning Banner */}
        <View style={{ 
          width: "90%",
          padding: 12,
          marginTop: 15,
          borderRadius: 4,
          backgroundColor: dark ? "#1D1F20" : "#FFEEEB",
        }}>
          <Shimmer dark={dark} style={{ width: "100%", height: 16, borderRadius: 4 }} />
        </View>

      </View>
    </View>
  );
};

export const ContestListItemSkeleton = ({ 
  dark = false,
  isCard = false
}: { 
  dark?: boolean;
  isCard?: boolean;
}) => {
  const borderColor = dark ? "#374151" : "#F3F4F6";
  const avatarBorderColor = dark ? "#1D1F20" : "#FFFFFF";

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: dark ? "#1D1F20" : "#FFFFFF",
        padding: 16,
        justifyContent: "space-between",
        borderBottomWidth: isCard ? 0 : 1,
        borderBottomColor: borderColor,
        borderRadius: isCard ? 12 : 0,
        marginHorizontal: isCard ? 16 : 0,
        marginBottom: isCard ? 12 : 0,
      }}
    >
      {/* Left Section: Avatars + details */}
      <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
        {/* Avatars */}
        <View style={{ flexDirection: "row", marginRight: 12 }}>
          <Shimmer
            dark={dark}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              borderWidth: 2,
              borderColor: avatarBorderColor,
              zIndex: 2,
            }}
          />
          <Shimmer
            dark={dark}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              marginLeft: -16,
              borderWidth: 2,
              borderColor: avatarBorderColor,
              zIndex: 1,
            }}
          />
        </View>

        {/* Text Details */}
        <View style={{ flex: 1, marginRight: 8 }}>
          <Shimmer
            dark={dark}
            style={{ width: 120, height: 16, borderRadius: 4, marginBottom: 6 }}
          />
          <Shimmer
            dark={dark}
            style={{ width: "80%", height: 12, borderRadius: 4, marginBottom: 8 }}
          />
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Shimmer dark={dark} style={{ width: 40, height: 16, borderRadius: 4 }} />
            <Shimmer dark={dark} style={{ width: 50, height: 16, borderRadius: 4 }} />
          </View>
        </View>
      </View>

      {/* Right Section: Status + Stake */}
      <View style={{ alignItems: "flex-end", marginLeft: 4, minWidth: 90 }}>
        <Shimmer
          dark={dark}
          style={{ width: 50, height: 12, borderRadius: 4, marginBottom: 8 }}
        />
        <Shimmer
          dark={dark}
          style={{ width: 70, height: 20, borderRadius: 4 }}
        />
      </View>
    </View>
  );
};
