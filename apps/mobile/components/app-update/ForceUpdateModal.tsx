import React from "react";
import {
  Linking,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Logger } from "@/services/logger";

interface ForceUpdateModalProps {
  visible: boolean;
  currentVersion: string | null;
  latestVersion: string | null;
  updateUrl: string | null;
  onRetry: () => void;
}

/**
 * Non-dismissible blocking gate for builds below the minimum supported
 * version. `onRequestClose={() => {}}` neutralises the Android back button and
 * there is deliberately no "Later"/close/backdrop affordance. The gate always
 * offers a way out: the platform store/APK destination when present, otherwise a
 * Retry action (which re-runs the release check) plus support guidance.
 */
export const ForceUpdateModal = ({
  visible,
  currentVersion,
  latestVersion,
  updateUrl,
  onRetry,
}: ForceUpdateModalProps) => {
  const handleUpdate = async () => {
    if (!updateUrl) return;
    try {
      await Linking.openURL(updateUrl);
    } catch (error) {
      Logger.error("Failed to open the app update destination", error);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {}}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.iconContainer}>
            <Ionicons name="cloud-download-outline" size={64} color="#1D9BF0" />
          </View>

          <Text style={styles.title}>Update required</Text>
          <Text style={styles.description}>
            This version of Skillgap is no longer supported. Update to keep using
            the app.
          </Text>

          <View style={styles.versionRow}>
            <Text style={styles.versionLabel}>Installed</Text>
            <Text style={styles.versionValue}>{currentVersion ?? "Unknown"}</Text>
          </View>
          <View style={styles.versionRow}>
            <Text style={styles.versionLabel}>Latest</Text>
            <Text style={styles.versionValue}>{latestVersion ?? "Unknown"}</Text>
          </View>

          {updateUrl ? (
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handleUpdate}
              accessibilityRole="button"
              accessibilityLabel="Open the app update"
            >
              <Text style={styles.primaryText}>Update now</Text>
            </TouchableOpacity>
          ) : (
            <>
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={onRetry}
                accessibilityRole="button"
                accessibilityLabel="Retry the update check"
              >
                <Text style={styles.primaryText}>Retry</Text>
              </TouchableOpacity>
              <Text style={styles.hint}>
                If the update link is unavailable, visit skillgap.co or contact
                support.
              </Text>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.85)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 30,
  },
  card: {
    width: "100%",
    backgroundColor: "#0A0A0A",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(29, 155, 240, 0.25)",
    paddingVertical: 32,
    paddingHorizontal: 24,
    alignItems: "center",
  },
  iconContainer: {
    backgroundColor: "rgba(29, 155, 240, 0.1)",
    padding: 24,
    borderRadius: 999,
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: "800",
    color: "#FFFFFF",
    marginBottom: 12,
    textAlign: "center",
  },
  description: {
    fontSize: 15,
    color: "#8F8F8F",
    lineHeight: 22,
    textAlign: "center",
    marginBottom: 24,
  },
  versionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(143, 143, 143, 0.25)",
  },
  versionLabel: {
    color: "#8F8F8F",
    fontSize: 14,
  },
  versionValue: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  primaryButton: {
    backgroundColor: "#1D9BF0",
    paddingVertical: 16,
    borderRadius: 100,
    width: "100%",
    alignItems: "center",
    marginTop: 24,
  },
  primaryText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  hint: {
    color: "#8F8F8F",
    fontSize: 13,
    textAlign: "center",
    marginTop: 16,
  },
});
