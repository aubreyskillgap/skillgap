import React, { useState } from "react";
import {
  Modal,
  Pressable,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  ChevronLeftIcon,
  EllipsisHorizontalIcon,
} from "react-native-heroicons/outline";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Media } from "@/services/media";
import { Router } from "@/services/router";
import { useProfileModalStore } from "@/services/profileModalStore";
import { useBlockUser } from "@/hooks/api/mutations/useBlockUser";

/**
 * Chat header (D-27): back (44x44 'Go back'), avatar + name (tap -> profile
 * modal), presence dot, and an ellipsis bottom sheet with a single destructive
 * Block row. No last-seen timestamp (v2). A report flow is intentionally NOT
 * built here (D-28).
 */
const ChatHeader = ({
  userId,
  username,
  image,
  isOnline,
  isDark,
}: {
  userId: string;
  username: string | null;
  image: string | null;
  isOnline: boolean;
  isDark: boolean;
}) => {
  const [sheetOpen, setSheetOpen] = useState(false);
  const blockUser = useBlockUser();
  // The chat screen is a full-screen tab route with no navigation header, so it
  // must reserve the status-bar/notch inset itself. Without this the row starts
  // at y=0 and the status bar clips the avatar and covers the username line.
  const insets = useSafeAreaInsets();

  return (
    <>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingTop: insets.top + 16,
          paddingHorizontal: 16,
          paddingBottom: 12,
          gap: 8,
        }}
      >
        <TouchableOpacity
          onPress={() => Router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{ width: 44, height: 44, justifyContent: "center" }}
        >
          <ChevronLeftIcon size={24} color={isDark ? "#FFFFFF" : "#020B12"} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => useProfileModalStore.getState().showProfile(userId)}
          accessibilityRole="button"
          accessibilityLabel={`View ${username ?? "profile"}`}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}
        >
          <View style={{ position: "relative", width: 36, height: 36 }}>
            <NetworkImage
              uri={Media.GetProfileImageUris(image).small}
              loadingUri={require("@/assets/images/profile-img.png")}
              style={{ width: 36, height: 36, borderRadius: 18 }}
            />
            <View
              accessibilityLabel={isOnline ? "Online" : "Offline"}
              style={{
                position: "absolute",
                bottom: 0,
                right: 0,
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: isOnline ? "#22C55E" : "#94A3B8",
                borderWidth: 2,
                borderColor: isDark ? "#0A0A0A" : "#FAFAFA",
              }}
            />
          </View>
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={{
              flex: 1,
              fontSize: 16,
              fontWeight: "600",
              color: isDark ? "#FFFFFF" : "#020B12",
            }}
          >
            {username ? `@${username}` : ""}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setSheetOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="More options"
          style={{ width: 44, height: 44, justifyContent: "center", alignItems: "flex-end" }}
        >
          <EllipsisHorizontalIcon size={24} color={isDark ? "#FFFFFF" : "#020B12"} />
        </TouchableOpacity>
      </View>

      <Modal
        transparent
        visible={sheetOpen}
        animationType="slide"
        onRequestClose={() => setSheetOpen(false)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)" }}
          onPress={() => setSheetOpen(false)}
        />
        <View
          style={{
            backgroundColor: isDark ? "#1D1F20" : "#FFFFFF",
            borderTopLeftRadius: 16,
            borderTopRightRadius: 16,
            paddingVertical: 12,
            paddingHorizontal: 20,
          }}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Block user"
            onPress={() => {
              setSheetOpen(false);
              blockUser.mutate(userId);
            }}
            style={{ paddingVertical: 16 }}
          >
            <Text style={{ fontSize: 16, fontWeight: "600", color: "#EF4444" }}>
              Block
            </Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </>
  );
};

export default ChatHeader;
