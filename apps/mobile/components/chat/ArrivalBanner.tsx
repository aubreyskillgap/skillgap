import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export interface ArrivalState {
  count: number;
  username: string | null;
  preview: string;
  conversationId: string;
  userId: string;
}

/**
 * App-level arrival banner (D-24), styled after `CustomToast` (92% width,
 * radius 12, top offset 60). Collapses multiple arrivals into
 * '{N} new messages' and shows a one-line preview otherwise. Tappable.
 */
const ArrivalBanner = ({
  arrival,
  isDark,
  onPress,
}: {
  arrival: ArrivalState;
  isDark: boolean;
  onPress: () => void;
}) => {
  const title =
    arrival.count > 1
      ? `${arrival.count} new messages`
      : arrival.username
        ? `@${arrival.username}`
        : "New message";

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Open conversation"
      style={{
        position: "absolute",
        top: 60,
        alignSelf: "center",
        width: "92%",
        backgroundColor: isDark ? "#0A0D14" : "#ffffff",
        borderRadius: 12,
        padding: 12,
        flexDirection: "row",
        alignItems: "center",
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
        elevation: 4,
        borderWidth: 1,
        borderColor: isDark ? "#1E222B" : "#F2F4F7",
        zIndex: 1000,
      }}
    >
      <Ionicons
        name="chatbubble-ellipses"
        size={24}
        color="#1D9BF0"
        style={{ marginRight: 12 }}
      />
      <View style={{ flex: 1 }}>
        <Text
          numberOfLines={1}
          style={{ fontSize: 14, fontWeight: "700", color: "#1D9BF0" }}
        >
          {title}
        </Text>
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          style={{ fontSize: 12, color: isDark ? "#94A3B8" : "#475467" }}
        >
          {arrival.count > 1 ? "Tap to view" : arrival.preview}
        </Text>
      </View>
    </TouchableOpacity>
  );
};

export default ArrivalBanner;
