import React from "react";
import { Controller } from "react-hook-form";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SectionProps, ContestMode } from "../types";

interface ContestModeSelectorProps extends SectionProps {
  categoryIsTeamBased: boolean;
  onModeChange?: (mode: ContestMode) => void;
}

const ContestModeSelector: React.FC<ContestModeSelectorProps> = ({
  control,
  theme,
  categoryIsTeamBased,
  onModeChange,
}) => {
  const styles = StyleSheet.create({
    container: {
      backgroundColor: theme === false ? "#ffffff" : "#1D1F20",
      borderColor: theme === false ? "#E7F4FD" : "#27292B",
      width: "90%",
      borderWidth: 1,
      borderRadius: 8,
      marginLeft: "auto",
      marginRight: "auto",
      padding: 15,
      marginTop: 15,
    },
    title: {
      fontSize: 16,
      fontWeight: "600",
      color: theme === false ? "#000" : "#fff",
      marginBottom: 15,
    },
    segmentContainer: {
      flexDirection: "row",
      backgroundColor: theme === false ? "#EDEFF1" : "#141414",
      borderRadius: 8,
      padding: 4,
    },
    segment: {
      flex: 1,
      paddingVertical: 10,
      alignItems: "center",
      borderRadius: 6,
    },
    activeSegment: {
      backgroundColor: theme === false ? "#FFFFFF" : "#1D1F20",
    },
    disabledSegment: {
      opacity: 0.4,
    },
    segmentText: {
      fontSize: 13,
      color: "#8F8F8F",
    },
    activeSegmentText: {
      color: theme === false ? "#000" : "#fff",
      fontWeight: "500",
    },
    helperText: {
      fontSize: 10,
      fontWeight: "600",
      color: "#1D9BF0",
      marginTop: 4,
    },
  });

  const modes: { key: ContestMode; label: string; description: string }[] = [
    { key: "private", label: "Private", description: "Challenge a specific opponent" },
    { key: "open", label: "Open", description: "Your contest will appear in the Arena, and anyone can join" },
    { key: "group", label: "Group", description: "Invite other users to join your contest, or form teams and battle it out" },
  ];

  return (
    <Controller
      control={control}
      name="mode"
      render={({ field: { onChange, value } }) => {
        const currentMode = categoryIsTeamBased ? "group" : value;
        const currentDescription = modes.find((m) => m.key === currentMode)?.description;

        return (
          <View style={styles.container}>
            <Text style={styles.title}>Contest Format</Text>
            <View style={styles.segmentContainer}>
              {modes.map((mode) => {
                const isActive = currentMode === mode.key;
                const isDisabled = categoryIsTeamBased && mode.key !== "group";

                return (
                  <TouchableOpacity
                    key={mode.key}
                    disabled={isDisabled}
                    onPress={() => {
                      if (!categoryIsTeamBased) {
                        onChange(mode.key);
                        onModeChange?.(mode.key);
                      }
                    }}
                    style={[
                      styles.segment,
                      isActive && styles.activeSegment,
                      isDisabled && styles.disabledSegment,
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        isActive && styles.activeSegmentText,
                      ]}
                    >
                      {mode.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <View
              style={{
                borderLeftWidth: 4,
                borderLeftColor: "#1D9BF0",
                backgroundColor: "#E7F4FD",
                borderRadius: 4,
                paddingLeft: 12,
                paddingVertical: 4,
                width: "100%",
                minHeight: 30,
                marginTop: 10,
              }}
            >
              <View
                style={{
                  width: 4,
                  backgroundColor: "#1D9BF0",
                  borderRadius: 9999,
                  marginRight: 4,
                }}
              />
              <Text style={{ fontSize: 10, color: "#1D9BF0", flexShrink: 1 }}>
                {currentDescription}
              </Text>
              {categoryIsTeamBased && (
                <Text style={[styles.helperText, { color: "#1D9BF0" }]}>
                  Note: This category requires a team to play
                </Text>
              )}
            </View>
          </View>
        );
      }}
    />
  );
};

export default ContestModeSelector;
