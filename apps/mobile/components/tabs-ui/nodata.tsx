import { useTheme } from "@/hooks/useThemeContext";
import { Router } from "@/services/router";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export const Nodata = () => {
  const { theme } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 20,
      }}
    >
      <Text
        style={{
          fontWeight: "600",
          fontSize: 16,
          marginBottom: 1,
          color: theme ? "#fff" : "#000",
        }}
      >
        Ouch!
      </Text>

      <Text
        style={{
          fontSize: 14,
          color: "#8F8F8F",
          textAlign: "center",
          fontWeight: "500",
        }}
      >
        You don’t have an active contest now
      </Text>

      <View style={{ flexDirection: "row", marginTop: 4 }}>
        <TouchableOpacity
          onPress={() => Router.push("/(tabs)/components/contest/createContest")}
        >
          <Text style={{ color: "#1D9BF0", fontSize: 14 }}>Create</Text>
        </TouchableOpacity>

        <Text style={{ fontSize: 14, color: "#777", fontWeight: "500" }}>
          {" "}
          or{" "}
        </Text>

        <TouchableOpacity onPress={() => Router.push("/mainApp/arena")}>
          <Text style={{ color: "#1D9BF0", fontSize: 14, fontWeight: "500" }}>
            Join contest
          </Text>
        </TouchableOpacity>

        <Text style={{ fontSize: 14, color: "#777", fontWeight: "500" }}>
          {" "}
          now
        </Text>
      </View>
    </View>
  );
};
