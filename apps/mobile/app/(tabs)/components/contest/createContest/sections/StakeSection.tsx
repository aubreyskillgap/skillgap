import React from "react";
import { Controller } from "react-hook-form";
import { StyleSheet, Text, View } from "react-native";
import Input from "@/components/ui/Input";
import { SectionProps } from "../types";

interface StakeSectionProps extends SectionProps {
  balance: number;
  minStake: number;
  error?: string;
}

const StakeSection: React.FC<StakeSectionProps> = ({
  control,
  theme,
  balance,
  minStake,
  error,
}) => {
  const styles = StyleSheet.create({
    container: {
      backgroundColor: theme === false ? "#ffffff" : "#1D1F20",
      borderColor: error ? "#ff4444" : theme === false ? "#E7F4FD" : "#27292B",
      width: "90%",
      borderWidth: 1,
      borderRadius: 8,
      marginLeft: "auto",
      marginRight: "auto",
      padding: 15,
      marginTop: 15,
    },
    label: {
      fontSize: 14,
      fontWeight: "500",
      color: theme === false ? "#666" : "#aaa",
      marginBottom: 8,
    },
    balanceRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 10,
    },
    balanceText: {
      fontSize: 12,
      color: "#8F8F8F",
    },
    balanceValue: {
      fontSize: 12,
      color: "#1D9BF0",
      fontWeight: "500",
    },
    errorText: {
      color: "#ff4444",
      fontSize: 12,
      marginTop: 5,
    },
  });

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Stake Amount</Text>
      <Controller
        control={control}
        name="stake"
        render={({ field: { onChange, value } }) => (
          <Input
            placeholder={`Minimum: ₦${minStake.toLocaleString()}`}
            value={value > 0 ? value.toLocaleString() : ""}
            onChangeText={(text) => {
              // Strip everything except numbers
              const cleanText = text.replace(/[^0-9]/g, "");
              const num = parseInt(cleanText, 10) || 0;
              onChange(num);
            }}
            keyboardType="numeric"
            error={error}
          />
        )}
      />
      <View style={styles.balanceRow}>
        <Text style={styles.balanceText}>Available Balance</Text>
        <Text style={styles.balanceValue}>₦{balance.toLocaleString()}</Text>
      </View>
    </View>
  );
};


export default StakeSection;
