import { useTheme } from "@/hooks/useThemeContext";
import React from "react";
import { Controller } from "react-hook-form";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SectionProps, ContestEnvironment } from "../types";

interface EnvironmentSelectorProps extends SectionProps {
  onEnvironmentChange?: (env: ContestEnvironment) => void;
}

const EnvironmentSelector: React.FC<EnvironmentSelectorProps> = ({
  control,
  theme,
  onEnvironmentChange,
}) => {
  const styles = StyleSheet.create({
    container: {
      flexDirection: "row",
      backgroundColor: theme === false ? "#EDEFF1" : "#1D1F20",
      borderRadius: 100,
      padding: 5,
      alignItems: "center",
      justifyContent: "space-between",
      width: "90%",
      alignSelf: "center",
    },
    button: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 100,
      alignItems: "center",
    },
    activeButton: {
      backgroundColor: theme === false ? "#FFFFFF" : "#141414",
    },
    text: {
      color: theme === false ? "#8F8F8F" : "#fff",
      fontSize: 14,
    },
    activeText: {
      color: theme === false ? "#000" : "#fff",
      fontSize: 14,
      fontWeight: "500",
    },
  });

  return (
    <Controller
      control={control}
      name="environment"
      render={({ field: { onChange, value } }) => (
        <View style={styles.container}>
          <TouchableOpacity
            onPress={() => {
              onChange("online");
              onEnvironmentChange?.("online");
            }}
            style={[styles.button, value === "online" && styles.activeButton]}
          >
            <Text style={[styles.text, value === "online" && styles.activeText]}>Online</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              onChange("offline");
              onEnvironmentChange?.("offline");
            }}
            style={[styles.button, value === "offline" && styles.activeButton]}
          >
            <Text style={[styles.text, value === "offline" && styles.activeText]}>Offline</Text>
          </TouchableOpacity>
        </View>
      )}
    />
  );
};

export default EnvironmentSelector;
