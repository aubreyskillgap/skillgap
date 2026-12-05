import React from "react";
import { Controller } from "react-hook-form";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SectionProps, ChallengeType } from "../types";

interface ChallengeTypeSelectorProps extends SectionProps {
  categoryIsTeamBased: boolean;
  onTypeChange?: (type: ChallengeType) => void;
}

const ChallengeTypeSelector: React.FC<ChallengeTypeSelectorProps> = ({
  control,
  theme,
  categoryIsTeamBased,
  onTypeChange,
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

  const types: { key: ChallengeType; label: string; description: string }[] = [
    { key: "1v1", label: "1 v 1", description: "Challenge a single opponent to a head-to-head battle" },
    { key: "multi", label: "Group Contest", description: "Multiple players compete. Last one standing wins!" },
    { key: "team", label: "Team Battle", description: "Form teams with friends and battle it out" },
  ];

  return (
    <Controller
      control={control}
      name="challengeType"
      render={({ field: { onChange, value } }) => {
        const currentType = categoryIsTeamBased ? "team" : value;
        const currentDescription = types.find((t) => t.key === currentType)?.description;

        return (
          <View style={styles.container}>
            <Text style={styles.title}>Challenge Type</Text>
            <View style={styles.segmentContainer}>
              {types.map((type) => {
                const isActive = currentType === type.key;
                const isDisabled = categoryIsTeamBased && type.key !== "team";

                return (
                  <TouchableOpacity
                    key={type.key}
                    disabled={isDisabled}
                    onPress={() => {
                      if (!categoryIsTeamBased) {
                        onChange(type.key);
                        onTypeChange?.(type.key);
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
                      {type.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <View
              style={{
                borderLeftWidth: 4,
                borderLeftColor: "#1D9BF0",
                backgroundColor: theme === false ? "#E7F4FD" : "#313335",
                borderRadius: 4,
                paddingLeft: 12,
                paddingVertical: 4,
                width: "100%",
                minHeight: 30,
                marginTop: 10,
              }}
            >
              <Text style={{ fontSize: 10, color: "#1D9BF0", flexShrink: 1 }}>
                {currentDescription}
              </Text>
              {categoryIsTeamBased && (
                <Text style={[styles.helperText, { color: "#1D9BF0" }]}>
                  Note: This category requires teams to play
                </Text>
              )}
            </View>
          </View>
        );
      }}
    />
  );
};

export default ChallengeTypeSelector;
