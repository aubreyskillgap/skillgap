import { emailValidation } from "@/services/formValidation";
import { Logger } from "@/services/logger";
import { Router } from "@/services/router";
import { ToastBox } from "@/services/toast";
import { User } from "@/services/user";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import {
  heightPercentageToDP as hp,
  widthPercentageToDP as wp,
} from "react-native-responsive-screen";
import { SafeAreaView } from "react-native-safe-area-context";
import Input, { PasswordTextBox } from "../../../components/ui/Input";
import Label from "../../../components/ui/Label";
import { useLogin } from "@/hooks/api/mutations/useLogin";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema, LoginFormData } from "@/hooks/forms/schemas";
import { useTheme } from "@/hooks/useThemeContext";

const Login = () => {
  const { mutateAsync: login, isPending } = useLogin();

  const { theme, setTheme } = useTheme();

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const routeTo = (url: any) => {
    Router.push(url);
  };

  useFocusEffect(
    useCallback(() => {
      reset();
    }, [reset])
  );

  const onSubmit = async (data: LoginFormData) => {
    try {
      const result = await login(data, {
        onError(error) {
          ToastBox("error", error.message || "Network error, please try again.");
          Logger.error("Login mutation error: " + error.message);
        },
        async onSuccess(data) {
          Logger.info("Login mutation success: " + data);
          if (data.success && data.data?.user) {
            // Pre-load user data to populate global state
            await User.Load();
            
            const user = data.data.user;
            if (!user.pin) {
              Router.push("/(tabs)/auth/createPin");
            } else if (!user.preferredCategories || user.preferredCategories.length === 0) {
              Router.push("/(tabs)/auth/preferredGames");
            } else {
              Router.replace("/(tabs)/mainApp");
            }
          }
        }
      });
    } catch (err: any) {
      // Error is already handled in onError callback
    }
  };

  return (
    <SafeAreaView
      style={{
        paddingTop: 40,
        height: "100%",
        backgroundColor: theme == false ? "#fff" : "#141414",
      }}
    >
      <ScrollView keyboardShouldPersistTaps="handled">
        <View
          style={{
            width: "100%", // w-full
            paddingHorizontal: 16, // px-4
            paddingTop: 24, // pt-6
          }}
        >
          <TouchableOpacity
            onPress={() => {
              Router.back();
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
              marginBottom: 32, // mb-8 → 8 * 4
              fontSize: 24, // text-2xl
              fontWeight: "600", // font-semibold
              color: theme == false ? "#020B12" : "#fff",
            }}
          >
            Sign In
          </Text>

          <View style={{ width: "100%", marginBottom: 16 }}>
            <Label>Email</Label>
            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input
                  type="email"
                  keyboardType="email-address"
                  placeholder="Enter email address"
                  onChangeText={onChange}
                  onBlur={onBlur}
                  value={value}
                  error={errors.email?.message}
                />
              )}
            />
          </View>
          <View style={{ width: "100%", marginBottom: 80 }}>
            <Label>Password</Label>
            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, onBlur, value } }) => (
                <PasswordTextBox
                  onChangeText={onChange}
                  onBlur={onBlur}
                  value={value}
                  error={errors.password?.message}
                />
              )}
            />
          </View>

          <TouchableOpacity
            onPress={handleSubmit(onSubmit)}
            style={{
              width: wp("90%"),
              height: hp("7%"),
              borderRadius: 100,
              padding: 10,
              backgroundColor: "#1D9BF0",
              flexDirection: "row",
              justifyContent: "center",
              alignItems: "center",
              alignSelf: "center", // marginHorizontal: 'auto' equivalent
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
                Sign in
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={{ alignItems: "center", paddingTop: 15 }}
            onPress={() => Router.push("/auth/recoverPassword/")}
          >
            <Text
              style={{
                alignItems: "center",
                color: "#1D9BF0",
                fontWeight: "600",
              }}
            >
              Recover Password
            </Text>
          </TouchableOpacity>
          <View style={{ alignItems: "center", justifyContent: "center", flexDirection: "row", paddingTop: 15 }}>
            <Text
              style={{
                alignItems: "center",
                fontWeight: "500",
                color: theme == false ? "#000" : "#fff",
              }}
            >
              Don’t have an account?
            </Text>
              <TouchableOpacity  onPress={() => routeTo("/(tabs)/auth/sign-up")}>
                <Text
                  style={{
                    alignItems: "center",
                    color: "#1D9BF0",
                    fontWeight: "500",
                    paddingLeft: 4,
                  }}
                >
                  Create Account
                </Text>
              </TouchableOpacity>
            
          </View>
        </View>
      </ScrollView>
      <StatusBar
        backgroundColor={theme === false ? "#fff" : "#141414"}
        barStyle={theme === false ? "dark-content" : "light-content"}
      />
    </SafeAreaView>
  );
};

export default Login;
