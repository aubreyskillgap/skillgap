import React from "react";
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView, StatusBar, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { maintenanceStore } from "@/services/maintenanceStore";
import { User } from "@/services/user";
import { useUserContext } from "@/hooks/useAppContext";
import { useMutation } from "@tanstack/react-query";

export const MaintenanceScreen = () => {
  const { transactionInfo } = useUserContext();

  const { mutate, isPending } = useMutation({
    mutationFn: () => User.Load(),
    onError: (error) => {
      // Still in maintenance or other error, handled by API interceptor (which triggers 503)
      console.log("Maintenance check failed:", error);
    },
  });

  const handleRetry = () => {
    mutate();
  };

  const maintenanceMessage = transactionInfo?.maintenanceMessage || 
    "Skill Gap is currently undergoing scheduled maintenance to improve our services. We'll be back online shortly!";

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.content}>
        <View style={styles.iconContainer}>
          <Ionicons name="construct-outline" size={80} color="#1D9BF0" />
        </View>
        
        <Text style={styles.title}>Under Maintenance</Text>
        <Text style={styles.description}>
          {maintenanceMessage}
        </Text>

        <TouchableOpacity 
          style={[styles.button, isPending && styles.buttonDisabled]} 
          onPress={handleRetry}
          disabled={isPending}
        >
          {isPending ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>Check Again</Text>
          )}
        </TouchableOpacity>
        
        <Text style={styles.footer}>Thank you for your patience.</Text>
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
  button: {
    backgroundColor: "#1D9BF0",
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 100,
    width: "100%",
    alignItems: "center",
  },
  buttonDisabled: {
    backgroundColor: "#1D9BF0",
    opacity: 0.6,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  footer: {
    position: "absolute",
    bottom: 50,
    color: "#555555",
    fontSize: 14,
  },
});
