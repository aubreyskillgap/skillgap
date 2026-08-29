import React from "react";
import { Controller, Control } from "react-hook-form";
import { StyleSheet, Text, View, Switch } from "react-native";
import { CreateContestFormValues } from "../types";

interface PlayAsTeamToggleProps {
  control: Control<CreateContestFormValues>;
  theme: boolean | null;
  categoryIsTeamBased: boolean;
}

const PlayAsTeamToggle: React.FC<PlayAsTeamToggleProps> = ({
  control,
  theme,
  categoryIsTeamBased,
}) => {
  const styles = StyleSheet.create({
    container: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: theme === false ? "#F7F7F7" : "#27292B",
      marginBottom: 10,
    },
    label: {
      fontSize: 16,
      fontWeight: "600",
      color: theme === false ? "#000" : "#fff",
    },
    description: {
      fontSize: 12,
      color: "#8F8F8F",
      marginTop: 2,
    },
  });

  return (
    <Controller
      control={control}
      name="playAsTeam"
      render={({ field: { onChange, value } }) => (
        <View style={styles.container}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={styles.label}>Play as Team</Text>
            <Text style={styles.description}>
              Form teams with your friends for a group vs group contest.
            </Text>
          </View>
          <Switch
            value={value}
            disabled={categoryIsTeamBased}
            onValueChange={onChange}
            trackColor={{ false: "#767577", true: "#1D9BF0" }}
          />
        </View>
      )}
    />
  );
};

export default PlayAsTeamToggle;
