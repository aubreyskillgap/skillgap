import Input from "@/components/ui/Input";
import { useResetPassword } from "@/hooks/api/mutations/useResetPassword";
import { resetPasswordSchema, ResetPasswordFormData } from "@/hooks/forms/schemas";
import { ToastBox } from "@/services/toast";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import { SafeAreaView } from "react-native-safe-area-context";
import { IRecoverAccount } from ".";
import { useTheme } from "@/hooks/useThemeContext";

const RecoverAccountPhase3 = ({ next, back }: IRecoverAccount) => {
  const { theme } = useTheme();

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    mode: "onBlur",
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  });

  const { mutate: resetPassword, isPending } = useResetPassword();

  useFocusEffect(
    useCallback(() => {
      reset({ password: "", confirmPassword: "" });
    }, [reset])
  );

  const onSubmit = (data: ResetPasswordFormData) => {
    resetPassword(data.password, {
      onSuccess: () => {
        next();
      },
      onError: (err: any) => {
        ToastBox("error", err.message || "Failed to reset password");
      },
    });
  };

  return (
    <SafeAreaView
      style={{
        paddingTop: 40,
        flex: 1,
        backgroundColor: theme == false ? "#fff" : "#141414",
      }}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 16,
        }}
      >
        <TouchableOpacity
          onPress={() => {
            back();
          }}
          style={{
            paddingLeft: 3,
            marginBottom: 24, // mb-6 → 6 × 4
            width: 30, // w-[30px]
            borderRadius: 9999,
          }}
        >
          <ChevronLeftIcon size={24} color={theme == false ? "#292D32" : "#fff"} />
        </TouchableOpacity>

        <Text
          style={{
            fontSize: 24,
            marginBottom: 40,
            fontWeight: "600",
            color: theme == false ? "#020B12" : "#fff",
          }}
        >
          Reset Password
        </Text>

        {/* Password Field */}
        <View style={{ width: "100%", marginBottom: 16 }}>
          <Text style={{ color: theme == false ? "#344054" : "#fff", marginBottom: 8 }}>Password</Text>
          <Controller
            control={control}
            name="password"
            render={({ field: { onChange, value, onBlur } }) => (
              <Input
                type="password"
                placeholder="Enter new password"
                onChangeText={onChange}
                onBlur={onBlur}
                value={value}
                error={errors.password?.message}
              />
            )}
          />
          {!errors.password && (
            <Text style={{ color: "gray", fontSize: 12, marginTop: 4 }}>
              At least 8-12 characters with uppercase, lowercase, number and special character
            </Text>
          )}
        </View>

        {/* Confirm Password Field */}
        <View style={{ width: "100%", marginBottom: 40 }}>
          <Text style={{ color: theme == false ? "#344054" : "#fff", marginBottom: 8 }}>Confirm Password</Text>
          <Controller
            control={control}
            name="confirmPassword"
            render={({ field: { onChange, value, onBlur } }) => (
              <Input
                type="password"
                placeholder="Confirm password"
                onChangeText={onChange}
                onBlur={onBlur}
                value={value}
                error={errors.confirmPassword?.message}
              />
            )}
          />
        </View>

        {/* Save Button */}
        <TouchableOpacity
          onPress={handleSubmit(onSubmit)}
          disabled={isPending}
          style={{
            width: "99%",
            height: 56,
            borderRadius: 100,
            padding: 10,
            backgroundColor: isPending ? "#8F8F8F" : "#1D9BF0",
            flexDirection: "row",
            justifyContent: "center",
            alignItems: "center",
            alignSelf: "center",
          }}
        >
          {isPending ? (
            <ActivityIndicator size={30} color="#ffffff" />
          ) : (
            <Text style={{ color: theme == false ? "#ffffff" : "#141414", fontSize: 14 }}>
              Reset Password
            </Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

export default RecoverAccountPhase3;
