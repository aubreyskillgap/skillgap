import React, { useEffect } from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Dimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { 
  GestureHandlerRootView,  
  Gesture, 
  GestureDetector,
} from "react-native-gesture-handler";
import Animated, { 
  useAnimatedStyle, 
  useSharedValue, 
  withSpring,
  interpolate,
  Extrapolation,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useTheme } from "@/hooks/useThemeContext";

const { height: SCREEN_HEIGHT } = Dimensions.get("window");
const DISMISS_THRESHOLD = SCREEN_HEIGHT * 0.2;
const FADE_DISTANCE = SCREEN_HEIGHT * 0.4;

interface PersonalizedSettingsModalProps {
  isVisible: boolean;
  onClose: () => void;
}

import { Router } from "@/services/router";

export const PersonalizedSettingsModal: React.FC<PersonalizedSettingsModalProps> = ({
  isVisible,
  onClose,
}) => {
  const { theme } = useTheme();
  const isDark = theme === true;
  const modalY = useSharedValue(SCREEN_HEIGHT);

  const styles = createStyles(isDark);

  const modalAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: modalY.value }],
  }));

  const overlayAnimatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      modalY.value,
      [0, FADE_DISTANCE],
      [1, 0],
      Extrapolation.CLAMP
    ),
  }));

  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      if (event.translationY > 0) {
        modalY.value = event.translationY;
      }
    })
    .onEnd((event) => {
      if (event.translationY > DISMISS_THRESHOLD || event.velocityY > 500) {
        modalY.value = withSpring(SCREEN_HEIGHT, { velocity: event.velocityY }, () => {
          scheduleOnRN(onClose);
        });
      } else {
        modalY.value = withSpring(0);
      }
    });

  useEffect(() => {
    if (isVisible) {
      modalY.value = withSpring(0);
    } else {
      modalY.value = withSpring(SCREEN_HEIGHT);
    }
  }, [isVisible]);

  return (
    <Modal
      visible={isVisible}
      transparent={true}
      statusBarTranslucent={true}
      animationType="none"
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[styles.overlay, overlayAnimatedStyle]}>
          <TouchableWithoutFeedback onPress={onClose}>
            <View style={StyleSheet.absoluteFill} />
          </TouchableWithoutFeedback>

          <Animated.View style={[styles.container, modalAnimatedStyle]}>
            <GestureDetector gesture={panGesture}>
              <View style={styles.header}>
                <View style={styles.handle} />
                <TouchableOpacity onPress={onClose} style={styles.backButton}>
                  <Ionicons name="chevron-back" size={28} color={isDark ? "#fff" : "#000"} />
                </TouchableOpacity>
              </View>
            </GestureDetector>

            <View style={styles.content}>
              <TouchableOpacity 
                style={styles.optionItem} 
                onPress={() => {
                  onClose();
                  Router.push('/(tabs)/components/personalizedSettings');
                }}
              >
                <View style={styles.optionTextContainer}>
                  <Text style={styles.optionTitle}>Block User</Text>
                  <Text style={styles.optionSubtitle}>Block any user and view block user list</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#1D9BF0" />
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.optionItem} 
                onPress={() => {
                  onClose();
                  Router.push('/(tabs)/components/arenaAlerts');
                }}
              >
                <View style={styles.optionTextContainer}>
                  <Text style={styles.optionTitle}>Arena Alert</Text>
                  <Text style={styles.optionSubtitle}>Get notifications from your target contest by using a filter</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#1D9BF0" />
              </TouchableOpacity>
            </View>
          </Animated.View>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
};

const createStyles = (isDark: boolean) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.5)",
      justifyContent: "flex-end",
    },
    container: {
      backgroundColor: isDark ? "#141414" : "#FAFAFA",
      borderTopLeftRadius: 32,
      borderTopRightRadius: 32,
      padding: 20,
      height: 400, // Reduced height for this specific modal
    },
    header: {
      alignItems: "center",
      marginBottom: 20,
    },
    handle: {
      width: 40,
      height: 5,
      backgroundColor: isDark ? "#333" : "#E5E7EB",
      borderRadius: 2.5,
      marginBottom: 20,
    },
    backButton: {
      alignSelf: "flex-start",
      padding: 5,
    },
    content: {
      gap: 16,
    },
    optionItem: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: 16,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: isDark ? "#262626" : "#E7F4FD",
      backgroundColor: isDark ? "#1A1A1A" : "#FFFFFF",
    },
    optionTextContainer: {
      flex: 1,
      marginRight: 10,
    },
    optionTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: isDark ? "#fff" : "#000",
      marginBottom: 4,
    },
    optionSubtitle: {
      fontSize: 12,
      color: "#9ca3af",
    },
  });
