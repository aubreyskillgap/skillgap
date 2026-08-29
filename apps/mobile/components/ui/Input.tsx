import { useTheme } from "@/hooks/useThemeContext";
import React, { useState } from "react";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { EyeIcon, EyeSlashIcon } from "react-native-heroicons/outline";
import {
  heightPercentageToDP as hp,
  widthPercentageToDP as wp,
} from "react-native-responsive-screen";

interface IInput {
  type?: string;
  className?: string;
  icon?: any;
  placeholder: string;
  onChangeText?: (value: string) => void;
  onBlur?: () => void;
  value?: string;
  error?: string;
  editable?: boolean;
  keyboardType?: "default" | "email-address" | "numeric" | "phone-pad" | "number-pad" | "decimal-pad";
  onSubmitEditing?: () => void;
  multiline?: boolean;
  numberOfLines?: number;
  maxLength?: number;
}

const Input = ({
  type,
  onChangeText,
  onBlur,
  icon,
  placeholder,
  value,
  error,
  editable = true,
  keyboardType = "default",
  onSubmitEditing,
  multiline = false,
  numberOfLines = 1,
  maxLength,
}: IInput) => {
  const [showPassword, setShowPassword] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const { theme } = useTheme();

  const handleFocus = () => {
    setIsFocused(true);
  };

  const handleBlur = () => {
    setIsFocused(false);
    onBlur?.();
  };

  return (
    <View style={{ width: "100%" }}>
      <View
        style={{
          overflow: "hidden",
          borderWidth: 1,
          borderColor: error ? "#F04438" : isFocused ? theme === false ? "#338AF3" : "#1D9BF0" : theme === false ? "#D0D5DD" : "#313335",
          flexDirection: "row",
          alignItems: "center",
          width: "100%",
          borderRadius: 24,
          paddingHorizontal: 12,
          marginTop: 8,
          position: "relative",
          backgroundColor: editable ? "transparent" : "#F2F4F7",
          opacity: editable ? 1 : 0.7,
          ...(isFocused && {
            borderWidth: 2,
          }),
        }}
      >
        <TextInput
          editable={editable}
          secureTextEntry={type === "password" && !showPassword}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder={placeholder}
          placeholderTextColor={"#8F8F8F"}
          onChangeText={onChangeText}
          value={value}
          keyboardType={keyboardType}
          onSubmitEditing={onSubmitEditing}
          multiline={multiline}
          numberOfLines={numberOfLines}
          maxLength={maxLength}
          style={{
            color: editable ? theme === false ? "#000" : '#fff' : "#667085",
            width: wp("80%"),
            height: multiline ? "auto" : hp("5.5%"),
            minHeight: multiline ? 100 : hp("5.5%"),
            alignItems: "center",
            textAlignVertical: multiline ? "top" : "center",
          }}
        />

        {icon && (
          <View
            style={{
              marginRight: 4,
            }}
          >
            {icon}
          </View>
        )}

        {type === "password" ? (
          <TouchableOpacity
            onPress={() => setShowPassword(!showPassword)}
            style={{
              position: "absolute",
              right: 12,
            }}
          >
            {showPassword ? (
              <EyeSlashIcon size={20} color="#1D9BF0" />
            ) : (
              <EyeIcon size={20} color="#1D9BF0" />
            )}
          </TouchableOpacity>
        ) : null}
      </View>
      {error && (
        <Text
          style={{
            color: "#F04438",
            fontSize: 12,
            marginTop: 4,
            paddingLeft: 12,
          }}
        >
          {error}
        </Text>
      )}
    </View>
  );
};

export default Input;

interface IPassWordTextBox {
  onChangeText?: (value: string) => void;
  onBlur?: () => void;
  value?: string;
  error?: string;
  placeholder?: string;
}

export const PasswordTextBox = ({
  onChangeText,
  onBlur,
  value,
  error,
  placeholder = "Enter password",
}: IPassWordTextBox) => {
  const [showPassword, setShowPassword] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const handleFocus = () => {
    setIsFocused(true);
  };

  const { theme } = useTheme();

  const handleBlur = () => {
    setIsFocused(false);
    onBlur?.();
  };
  return (
    <View style={{ width: "100%" }}>
      <View
        style={{
          borderWidth: 1,
          borderColor: error ? "#F04438" : isFocused ? theme === false ? "#338AF3" : "#1D9BF0" : theme === false ? "#D0D5DD" : "#313335",
          flexDirection: "row",
          alignItems: "center",
          width: "100%",
          borderRadius: 24,
          paddingHorizontal: 12,
          marginTop: 8,
          position: "relative",
          backgroundColor: "transparent",
          ...(isFocused && {
            borderWidth: 2,
          }),
        }}
      >
        <TextInput
          secureTextEntry={!showPassword}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder={placeholder}
          placeholderTextColor={theme == false ? "#8F8F8F" : "#8F8F8F"}
          onChangeText={onChangeText}
          value={value}
          style={{
            color: theme == false ? "#000" : "#fff",
            width: wp("80%"),
            height: hp("5.5%"),
          }}
        />

        <TouchableOpacity
          onPress={() => setShowPassword(!showPassword)}
          style={{
            position: "absolute",
            right: 12,
          }}
        >
          {showPassword ? (
            <EyeSlashIcon size={20} color="#1D9BF0" />
          ) : (
            <EyeIcon size={20} color="#1D9BF0" />
          )}
        </TouchableOpacity>
      </View>
      {error && (
        <Text
          style={{
            color: "#F04438",
            fontSize: 12,
            marginTop: 4,
            paddingLeft: 12,
          }}
        >
          {error}
        </Text>
      )}
    </View>
  );
};
