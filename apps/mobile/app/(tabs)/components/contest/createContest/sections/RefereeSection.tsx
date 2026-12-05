import React from "react";
import { Controller, useFormContext } from "react-hook-form";
import { StyleSheet, Text, View } from "react-native";
import Input from "@/components/ui/Input";
import { RefereeSectionProps } from "../types";

const RefereeSection: React.FC<RefereeSectionProps> = ({
  control,
  theme,
  isOffline,
}) => {
  const { formState: { errors } } = useFormContext();
  const hasError = !!errors.refereeTag || !!errors.refereeEmail;

  if (!isOffline) return null;

  const styles = StyleSheet.create({
    container: {
      backgroundColor: theme === false ? "#ffffff" : "#1D1F20",
      borderColor: hasError ? "#ff4444" : (theme === false ? "#E7F4FD" : "#27292B"),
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
      marginBottom: 10,
    },
    subtitle: {
      fontSize: 12,
      color: "#8F8F8F",
      marginBottom: 15,
    },
    label: {
      fontSize: 14,
      fontWeight: "500",
      color: theme === false ? "#666" : "#aaa",
      marginBottom: 8,
      marginTop: 10,
    },
  });

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Referee</Text>
      <Text style={styles.subtitle}>
        A referee is required for offline contests to validate the result.
      </Text>

      <Text style={styles.label}>Referee Skillgap Tag</Text>
      <Controller
        control={control}
        name="refereeTag"
        render={({ field: { onChange, value }, fieldState: { error } }) => (
          <Input
            placeholder="e.g @referee"
            value={value}
            onChangeText={onChange}
            error={error?.message}
          />
        )}
      />

      <Text style={styles.label}>Or Referee Email</Text>
      <Controller
        control={control}
        name="refereeEmail"
        render={({ field: { onChange, value }, fieldState: { error } }) => (
          <Input
            placeholder="referee@email.com"
            value={value}
            onChangeText={onChange}
            keyboardType="email-address"
            error={error?.message}
          />
        )}
      />
    </View>
  );
};

export default RefereeSection;
