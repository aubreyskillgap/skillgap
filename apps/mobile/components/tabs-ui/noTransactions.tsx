import { useTheme } from "@/hooks/useThemeContext";
import { Router } from "@/services/router";
import { TransactionType } from "@/services/transaction";
import React from "react";
import { Text, TouchableOpacity, View, Image } from "react-native";

interface NoTransactionsProps {
  type: TransactionType | null;
}

export const NoTransactions = ({ type }: NoTransactionsProps) => {
  const { theme } = useTheme();

  const getMessage = () => {
    switch (type) {
      case "deposit":
        return "You haven’t made any deposits yet.";
      case "withdrawal":
        return "You haven’t made any withdrawals yet.";
      case "contest":
        return "You haven’t participated in any paid contests yet.";
      default:
        return "You don’t have any transactions yet.";
    }
  };

  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 20,
        marginTop: 40,
      }}
    >
       <View
        style={{
          width: 80,
          height: 80,
          borderRadius: 40,
          backgroundColor: theme ? "#1D1F20" : "#F8F8F8",
          justifyContent: "center",
          alignItems: "center",
          marginBottom: 20,
        }}
      >
        <Image 
          source={require("@/assets/icons/withdraw-icon.png")} 
          style={{ width: 40, height: 40, tintColor: "#8F8F8F" }} 
        />
      </View>

      <Text
        style={{
          fontWeight: "600",
          fontSize: 18,
          marginBottom: 8,
          color: theme ? "#fff" : "#000",
        }}
      >
        No Transactions Found
      </Text>

      <Text
        style={{
          fontSize: 14,
          color: "#8F8F8F",
          textAlign: "center",
          fontWeight: "500",
          marginBottom: 24,
          lineHeight: 20,
        }}
      >
        {getMessage()}
      </Text>

      <View style={{ gap: 12, flexDirection: 'row' }}>
        <TouchableOpacity
          onPress={() => Router.push("/(tabs)/components/wallet/deposit")}
          style={{
            backgroundColor: "#1D9BF0",
            paddingVertical: 10,
            paddingHorizontal: 20,
            borderRadius: 12,
          }}
        >
          <Text style={{ color: "#fff", fontSize: 14, fontWeight: "600" }}>Deposit Now</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => Router.push("/mainApp/arena")}
          style={{
            borderWidth: 1,
            borderColor: "#1D9BF0",
            paddingVertical: 10,
            paddingHorizontal: 20,
            borderRadius: 12,
          }}
        >
          <Text style={{ color: "#1D9BF0", fontSize: 14, fontWeight: "600" }}>Join Contest</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};
