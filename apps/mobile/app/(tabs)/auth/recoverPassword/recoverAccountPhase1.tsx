import Input from "@/components/ui/Input";
import { useForgotPassword } from "@/hooks/api/mutations/useForgotPassword";
import { forgotPasswordSchema, ForgotPasswordFormData } from "@/hooks/forms/schemas";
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
import { IRecoverAccount } from ".";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@/hooks/useThemeContext";

const RecoverAccountPhase1 = ({ next, back }: IRecoverAccount) => {
  const { theme } = useTheme();

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
    },
  });

  const { mutate: forgotPassword, isPending } = useForgotPassword();

  const handleEmailSubmission = (data: ForgotPasswordFormData) => {
    forgotPassword(data.email, {
      onSuccess: () => {
        next();
      },
      onError: (err: any) => {
        ToastBox("error", err?.message || "Failed to send OTP");
      },
    });
  };

  useFocusEffect(
    useCallback(() => {
      reset({ email: "" });
    }, [reset])
  );

  return (
    <SafeAreaView
      style={{
        paddingTop: 40,
        flex: 1,
        backgroundColor: theme == false ? "#fff" : "#141414",
      }}
    >
      <ScrollView
        style={{ flex: 1, paddingHorizontal: 16 }}
        keyboardShouldPersistTaps="handled"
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
          <ChevronLeftIcon size={24} color={"#292D32"} />
        </TouchableOpacity>

        <View>
          <Text
            style={{
              fontSize: 24, // text-2xl
              fontWeight: "600", // font-semibold
              color: theme == false ? "#020B12" : "#fff",
            }}
          >
            Recover Account
          </Text>

          <Text
            style={{
              color: theme == false ? "#000000" : "#8F8F8F",
              marginTop: 30,
              marginBottom: 10,
            }}
          >
            Enter email address associated with your existing account to receive
            a verification code
          </Text>

          <Controller
            control={control}
            name="email"
            render={({ field: { onChange, value } }) => (
              <Input
                type="email"
                placeholder="Enter Email"
                onChangeText={onChange}
                value={value}
                error={errors.email?.message}
              />
            )}
          />

          <TouchableOpacity
            onPress={handleSubmit(handleEmailSubmission)}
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
              marginTop: 20,
              alignSelf: "center", // replaces margin: "auto"
            }}
          >
            {isPending ? (
              <ActivityIndicator size={30} color="#ffffff" />
            ) : (
              <Text
                style={{
                  color: theme == false ? "#ffffff" : "#141414",
                  fontSize: 14,
                }}
              >
                Proceed
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default RecoverAccountPhase1;
