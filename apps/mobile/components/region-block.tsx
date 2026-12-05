import React from "react";
import { View, Text, StyleSheet, SafeAreaView, StatusBar } from "react-native";
import { Ionicons } from "@expo/vector-icons";

/**
 * Full-screen region block gate (D-12). Mirrors `maintenance.tsx`'s branded
 * layout, but is STATIC: it is intentionally non-actionable and offers NO
 * transient "Check Again"/retry that could clear the block. The condition is
 * account-country based (D-01), not a transient outage, so there is nothing to
 * re-check from the client (D-12/T-07-12). It clears only on app restart.
 *
 * UX only — the client block screen is bypassable and the server guard
 * (07-01/07-02) remains the authoritative control (T-07-11).
 */
export const RegionBlockScreen = () => {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.content}>
        <View style={styles.iconContainer}>
          <Ionicons name="globe-outline" size={80} color="#1D9BF0" />
        </View>

        <Text style={styles.title}>Not Available in Your Region</Text>
        <Text style={styles.description}>
          {"Skillgap isn't available in your region. Money movement is disabled."}
        </Text>

        <View style={styles.noteContainer}>
          <Text style={styles.note}>
            Contact support if you believe this is a mistake.
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0A0A0A",
  },
  content: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 30,
  },
  iconContainer: {
    backgroundColor: "rgba(29, 155, 240, 0.1)",
    padding: 30,
    borderRadius: 999,
    marginBottom: 40,
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: "#FFFFFF",
    marginBottom: 16,
    textAlign: "center",
  },
  description: {
    fontSize: 16,
    color: "#8F8F8F",
    lineHeight: 24,
    textAlign: "center",
    marginBottom: 40,
  },
  noteContainer: {
    backgroundColor: "rgba(143, 143, 143, 0.1)",
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    width: "100%",
    alignItems: "center",
  },
  note: {
    color: "#8F8F8F",
    fontSize: 14,
    textAlign: "center",
  },
});
