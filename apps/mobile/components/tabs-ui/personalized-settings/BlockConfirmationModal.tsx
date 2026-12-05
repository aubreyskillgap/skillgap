import React from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, Image, ActivityIndicator } from 'react-native';
import { useTheme } from '@/hooks/useThemeContext';

interface BlockConfirmationModalProps {
  isVisible: boolean;
  onClose: () => void;
  onConfirm: () => void;
  tag: string;
  isLoading?: boolean;
}

export const BlockConfirmationModal: React.FC<BlockConfirmationModalProps> = ({
  isVisible,
  onClose,
  onConfirm,
  tag,
  isLoading
}) => {
  const { theme } = useTheme();
  const isDark = theme === true;

  return (
    <Modal animationType="fade" transparent={true} visible={isVisible}>
      <View style={styles.modalContainer}>
        <View style={[styles.modalContent, { backgroundColor: isDark ? '#1A1A1A' : '#fff' }]}>
          <Image
            source={require("@/assets/icons/warning.png")}
            style={styles.warningIcon}
          />
          <Text style={[styles.modalTitle, { color: isDark ? '#fff' : '#000' }]}>Block User?</Text>
          <Text style={styles.modalText}>
            Are you sure you want to block {tag}? They will no longer be able to interact with you or see your contests.
          </Text>
          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[styles.confirmButton, isLoading && { opacity: 0.7 }]}
              onPress={onConfirm}
              disabled={isLoading}
            >
              {isLoading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.confirmText}>Block User</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.cancelButton, { borderColor: isDark ? '#333' : '#E7F4FD' }]}
              onPress={onClose}
              disabled={isLoading}
            >
              <Text style={[styles.cancelText, { color: isDark ? '#fff' : '#000' }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.7)",
  },
  modalContent: {
    padding: 24,
    borderRadius: 24,
    alignItems: "center",
    width: "85%",
  },
  warningIcon: {
    width: 80,
    height: 80,
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 8,
  },
  modalText: {
    color: "#9CA3AF",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
  },
  buttonRow: {
    width: '100%',
    gap: 12,
  },
  confirmButton: {
    backgroundColor: "#EF4444",
    paddingVertical: 14,
    borderRadius: 28,
    width: '100%',
    alignItems: "center",
  },
  confirmText: {
    color: "#FFF",
    fontSize: 16,
    fontWeight: "bold",
  },
  cancelButton: {
    paddingVertical: 14,
    borderRadius: 28,
    borderWidth: 1,
    width: '100%',
    alignItems: "center",
  },
  cancelText: {
    fontSize: 16,
    fontWeight: "600",
  },
});
