import React, { useState } from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  StatusBar,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import { Router } from "@/services/router";
import { useCreatePin } from "@/hooks/api/mutations/useCreatePin";
import { useTheme } from "@/hooks/useThemeContext";

const CreatePin = () => {
  const [pin, setPin] = useState("");
  const { mutateAsync: createPin, isPending } = useCreatePin();
  const { theme } = useTheme();

  const handleKeyPress = async (key: string) => {
    if (isPending) return;

    if (key === "back") {
      setPin((prev) => prev.slice(0, -1));
    } else if (key === "ok") {
      if (pin.length === 4) {
        try {
          await createPin(pin);
          Router.push("/(tabs)/auth/preferredGames");
        } catch (err) {
          // Error handled by mutation onError
        }
      }
    } else {
      if (pin.length < 4) {
        setPin((prev) => prev + key);
      }
    }
  };

  const renderKey = (key: string, label?: string) => {
    let content;
    if (key === "back") {
      content = <ChevronLeftIcon size={24} color={theme == false ? "#1D9BF0" : "#fff"} />;
    } else {
      content = (
        <View style={styles.keyContent}>
          {key === "ok" && isPending ? (
            <ActivityIndicator color="#1D9BF0" />
          ) : (
            <Text style={[styles.keyText, key === "ok" && styles.okText, { color: theme == false ? "#1D9BF0" : "#fff" }]}>
              {label || key}
            </Text>
          )}
        </View>
      );
    }

    return (
      <TouchableOpacity
        key={key}
        style={styles.key}
        onPress={() => handleKeyPress(key)}
      >
        {content}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme == false ? "#fff" : "#141414" }]}>
      <StatusBar
        backgroundColor={theme === false ? "#fff" : "#141414"}
        barStyle={theme === false ? "dark-content" : "light-content"}
      />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => Router.back()} style={styles.backButton}>
          <ChevronLeftIcon size={28} color={theme == false ? "#000" : "#fff"} />
        </TouchableOpacity>
      </View>

      <View style={styles.content}>

        <Text style={[styles.title, { color: theme == false ? "#000" : "#fff" }]}>Create PIN</Text>
        <Text style={[styles.subtitle, { color: theme == false ? "#000" : "#8F8F8F" }]}>
          Create a 4 digit pin for your account to help us authenticate any transaction in your account
        </Text>

        <View style={styles.pinContainer}>
          {[0, 1, 2, 3].map((i) => (
            <View
              key={i}
              style={[
                styles.pinBox,
                { backgroundColor: theme == false ? "#F9FAFB" : "#141414", borderColor: theme == false ? "#D0D5DD" : "#FFFFFF4A" },
                pin.length > i && styles.pinBoxFilled,
              ]}
            >
              {pin.length > i && <View style={styles.dot} />}
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.keypadContainer, { backgroundColor: theme == false ? "#EBF5FF" : "#1D1F20" }]}>
        <View style={styles.row}>
          {["1", "2", "3"].map((k) => renderKey(k))}
        </View>
        <View style={styles.row}>
          {["4", "5", "6"].map((k) => renderKey(k))}
        </View>
        <View style={styles.row}>
          {["7", "8", "9"].map((k) => renderKey(k))}
        </View>
        <View style={styles.row}>
          {renderKey("back")}
          {renderKey("0")}
          {renderKey("ok")}
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    marginTop: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
  },
  content: {
    paddingHorizontal: 25,
    marginTop: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    // color: "#000",
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 14,
    color: "#475467",
    lineHeight: 20,
    marginBottom: 40,
  },
  pinContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    marginBottom: 40,
  },
  pinBox: {
    width: 60,
    height: 60,
    borderRadius: 8,
    borderWidth: 1,
    // borderColor: "#D0D5DD",
    justifyContent: "center",
    alignItems: "center",
    // backgroundColor: "#F9FAFB",
  },
  pinBoxFilled: {
    borderColor: "#1D9BF0",
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#1D9BF0",
  },
  keypadContainer: {
    // backgroundColor: "#EBF5FF",
    borderRadius: 8,
    paddingVertical: 20,
    paddingHorizontal: 20,
    marginHorizontal: 20,
    
    // position: "absolute",
    // bottom: 0,
    // left: 0,
    // right: 0,
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  key: {
    flex: 1,
    height: 60,
    justifyContent: "center",
    alignItems: "center",
  },
  keyContent: {
    justifyContent: "center",
    alignItems: "center",
  },
  keyText: {
    fontSize: 24,
    // color: "#1D9BF0",
    fontWeight: "500",
  },
  okText: {
    fontSize: 20,
  },
});

export default CreatePin;
