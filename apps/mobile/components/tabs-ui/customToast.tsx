import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View, TouchableOpacity } from "react-native";
import Toast from "react-native-toast-message";

const CustomToast = ({ text1, text2, type, props }: any) => {
  const isDark = props?.theme === false;

  const config = {
    success: {
      color: "#00BA88",
      icon: "checkmark-circle" as const,
    },
    error: {
      color: "#F04438",
      icon: "close-circle" as const,
    },
    info: {
      color: "#1D9BF0",
      icon: "information-circle" as const,
    },
    warning: {
      color: "#FBC02D",
      icon: "alert-circle" as const,
    },
    custom: {
      color: "#1D9BF0",
      icon: "information-circle" as const,
    }
  };

  const currentConfig = config[type as keyof typeof config] || config.info;

  const styles = StyleSheet.create({
    toastContainer: {
      backgroundColor: isDark ? "#0A0D14" : "#ffffff",
      borderRadius: 12,
      padding: 12,
      width: '92%',
      flexDirection: 'row',
      alignItems: 'flex-start',
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 12,
      elevation: 1,
      borderWidth: 1,
      borderColor: isDark ? "#1E222B" : "#F2F4F7",
    },
    iconContainer: {
      marginRight: 12,
      marginTop: 2,
    },
    contentContainer: {
      flex: 1,
    },
    titleText: {
      fontSize: 14,
      fontWeight: "700",
      color: currentConfig.color,
      marginBottom: 2,
    },
    descriptionText: {
      fontSize: 12,
      color: isDark ? "#94A3B8" : "#475467",
      lineHeight: 20,
    },
    closeButton: {
      marginLeft: 12,
      padding: 4,
    },
  });

  return (
    <View style={styles.toastContainer}>
      <View style={styles.iconContainer}>
        <Ionicons name={currentConfig.icon} size={24} color={currentConfig.color} />
      </View>
      
      <View style={styles.contentContainer}>
        {text1 && <Text style={styles.titleText}>{text1}</Text>}
        {text2 && <Text style={styles.descriptionText}>{text2}</Text>}
      </View>

      <TouchableOpacity onPress={() => Toast.hide()} style={styles.closeButton}>
        <Ionicons name="close" size={20} color={isDark ? "#64748B" : "#98A2B3"} />
      </TouchableOpacity>
    </View>
  );
};

export default CustomToast;
