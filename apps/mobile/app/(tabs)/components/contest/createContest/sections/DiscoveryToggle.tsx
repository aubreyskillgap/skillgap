import React from "react";
import { Controller } from "react-hook-form";
import { StyleSheet, Text, View, Switch } from "react-native";
import { SectionProps, CreateContestFormValues } from "../types";

interface DiscoveryToggleProps extends SectionProps {}


const DiscoveryToggle: React.FC<DiscoveryToggleProps> = ({
  control,
  theme,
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
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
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
      name="listInArena"
      render={({ field: { onChange, value } }) => (
        <View style={styles.container}>
          <View style={styles.row}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={styles.label}>List in Arena</Text>
              <Text style={styles.description}>
                Allow anyone to discover and join your contest from the Arena.
              </Text>
            </View>
            <Switch
              value={value}
              onValueChange={onChange}
              trackColor={{ false: "#767577", true: "#1D9BF0" }}
            />
          </View>
        </View>
      )}
    />
  );
};

export default DiscoveryToggle;
