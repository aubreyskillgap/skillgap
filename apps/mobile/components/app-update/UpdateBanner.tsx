import React from "react";
import {
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Logger } from "@/services/logger";

interface UpdateBannerProps {
  latestVersion: string;
  updateUrl: string | null;
  onDismiss: () => void;
}

/**
 * Dismissible optional-update banner. Bottom-anchored above the safe-area inset
 * and clear of the tab bar so it does not collide with the top-region app
 * banners (chat arrival banner / toasts). The action is hidden when the API did
 * not supply a destination for this platform.
 */
export const UpdateBanner = ({
  latestVersion,
  updateUrl,
  onDismiss,
}: UpdateBannerProps) => {
  const insets = useSafeAreaInsets();

  const handleUpdate = () => {
    if (!updateUrl) return;
    Linking.openURL(updateUrl).catch((error) => {
      Logger.error("Failed to open the app update destination", error);
    });
  };

  return (
    <View style={[styles.container, { bottom: insets.bottom + 84 }]}>
      <View style={styles.iconContainer}>
        <Ionicons name="cloud-download-outline" size={22} color="#1D9BF0" />
      </View>

      <View style={styles.textContainer}>
        <Text style={styles.title}>Update available</Text>
        <Text style={styles.subtitle}>Version {latestVersion} is ready.</Text>
      </View>

      {updateUrl ? (
        <TouchableOpacity
          style={styles.updateButton}
          onPress={handleUpdate}
          accessibilityRole="button"
          accessibilityLabel="Open the app update"
        >
          <Text style={styles.updateText}>Update</Text>
        </TouchableOpacity>
      ) : null}

      <TouchableOpacity
        style={styles.dismissButton}
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel="Dismiss update notice"
      >
        <Ionicons name="close" size={18} color="#8F8F8F" />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#141414",
    borderWidth: 1,
    borderColor: "rgba(29, 155, 240, 0.35)",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    zIndex: 9000,
    elevation: 12,
  },
  iconContainer: {
    backgroundColor: "rgba(29, 155, 240, 0.12)",
    padding: 8,
    borderRadius: 999,
    marginRight: 12,
  },
  textContainer: {
    flex: 1,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  subtitle: {
    color: "#8F8F8F",
    fontSize: 13,
    marginTop: 2,
  },
  updateButton: {
    backgroundColor: "#1D9BF0",
    borderRadius: 100,
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginLeft: 8,
  },
  updateText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  dismissButton: {
    padding: 6,
    marginLeft: 4,
  },
});
