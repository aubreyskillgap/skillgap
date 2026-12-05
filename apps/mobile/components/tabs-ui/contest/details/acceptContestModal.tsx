import React from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
  ActivityIndicator,
} from "react-native";
import { useTheme } from "@/hooks/useThemeContext";
import { formatNumber } from "@/services/formValidation";
import { formatNaira } from "@/utitlity/currency";

interface AcceptContestModalProps {
  isVisible: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  stake: number;
  loading?: boolean;
  isReferee?: boolean;
}

export const AcceptContestModal: React.FC<AcceptContestModalProps> = ({
  isVisible,
  onConfirm,
  onCancel,
  stake,
  loading,
  isReferee,
}) => {
  const { theme } = useTheme();

  const styles = StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.7)",
      justifyContent: "center",
      alignItems: "center",
    },
    container: {
      width: "85%",
      backgroundColor: theme === false ? "#FFFFFF" : "#1A1A1A",
      borderRadius: 24,
      padding: 24,
      alignItems: "center",
      elevation: 5,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 3.84,
    },
    iconContainer: {
      width: 80,
      height: 80,
      backgroundColor: theme === false ? "#F0F9FF" : "#1E293B",
      borderRadius: 40,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: 16,
    },
    icon: {
      width: 45,
      height: 45,
    },
    title: {
      fontSize: 22,
      fontWeight: "700",
      color: theme === false ? "#0F172A" : "#FFFFFF",
      marginBottom: 8,
      textAlign: "center",
    },
    subtitle: {
      fontSize: 14,
      color: theme === false ? "#64748B" : "#94A3B8",
      textAlign: "center",
      lineHeight: 20,
      marginBottom: 24,
    },
    stakeHighlight: {
      fontWeight: "700",
      color: "#1D9BF0",
    },
    buttonContainer: {
      flexDirection: "row",
      width: "100%",
      gap: 12,
    },
    confirmButton: {
      flex: 1,
      backgroundColor: "#1D9BF0",
      borderRadius: 100,
      height: 52,
      justifyContent: "center",
      alignItems: "center",
    },
    confirmButtonText: {
      color: "#FFFFFF",
      fontSize: 14,
      fontWeight: "600",
    },
    cancelButton: {
      flex: 1,
      borderRadius: 100,
      height: 52,
      justifyContent: "center",
      alignItems: "center",
      borderWidth: 1,
      borderColor: theme === false ? "#E2E8F0" : "#334155",
    },
    cancelButtonText: {
      color: theme === false ? "#64748B" : "#94A3B8",
      fontSize: 14,
      fontWeight: "600",
    },
  });

  return (
    <Modal
      visible={isVisible}
      transparent
      animationType="fade"
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.iconContainer}>
            <Image
              source={theme == false
                ? require("@/assets/icons/confirmLight.png")
                : require("@/assets/icons/confirmDark.png")}
              style={styles.icon}
              resizeMode="contain"
            />
          </View>

          <Text style={styles.title}>
            {isReferee ? "Referee Invitation" : "Ready to compete?"}
          </Text>
          <Text style={styles.subtitle}>
            {isReferee ? (
              "You are invited to referee this contest. You will earn a commission upon settlement."
            ) : (
              <>
                You choose to join this contest. A stake of{" "}
                <Text style={styles.stakeHighlight}>{formatNaira(stake)}</Text> will
                be deducted from your balance.
              </>
            )}
          </Text>

          <View style={styles.buttonContainer}>
            <TouchableOpacity
              style={styles.confirmButton}
              onPress={onConfirm}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmButtonText}>
                  {isReferee ? "Accept" : "Join"}
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={onCancel}
              disabled={loading}
            >
              <Text style={styles.cancelButtonText}>Later</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};
