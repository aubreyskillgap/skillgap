import Input, { PasswordTextBox } from "@/components/ui/Input";
import Label from "@/components/ui/Label";
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  heightPercentageToDP as hp,
  widthPercentageToDP as wp,
} from "react-native-responsive-screen";
import { AuthSession } from "@/services/authSession";
import { Logger } from "@/services/logger";
import { Router } from "@/services/router";
import { useFocusEffect } from "@react-navigation/native";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import { ChevronDownIcon } from "react-native-heroicons/solid";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signupSchema, SignupFormData } from "@/hooks/forms/schemas";
import CountryPicker, { CountryCode, Country } from "react-native-country-picker-modal";
import { useSignUp } from "@/hooks/api/mutations/useSignUp";
import { useLogin } from "@/hooks/api/mutations/useLogin";
import { useCheckEmail } from "@/hooks/api/queries/useCheckEmail";
import { useCheckUsername } from "@/hooks/api/queries/useCheckUsername";
import { useCheckPhone } from "@/hooks/api/queries/useCheckPhone";
import CustomImagePicker from "@/components/shared/ImagePicker";
import { useTheme } from "@/hooks/useThemeContext";

const SignUp = () => {
  const { mutateAsync: signup, isPending: isSignupPending } = useSignUp();
  const { mutateAsync: login, isPending: isLoginPending } = useLogin();

  const { theme } = useTheme();

  const [countryCode, setCountryCode] = useState<CountryCode>("NG");
  const [showCountryPicker, setShowCountryPicker] = useState(false);
  const [profileImage, setProfileImage] = useState<any>(null);
  const [emailToCheck, setEmailToCheck] = useState("");
  const [usernameToCheck, setUsernameToCheck] = useState("");
  const [phoneToCheck, setPhoneToCheck] = useState("");

  const { data: emailCheckData } = useCheckEmail(emailToCheck);
  const { data: usernameCheckData } = useCheckUsername(usernameToCheck);
  const { data: phoneCheckData } = useCheckPhone(phoneToCheck);

  const isLoading = isSignupPending || isLoginPending;

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    watch,
    trigger,
    formState: { errors },
  } = useForm<SignupFormData>({
    resolver: useMemo(() => {
      let schema = signupSchema;

      // Email availability refinement
      schema = schema.refine(
        (data) => {
          if (
            emailCheckData &&
            !emailCheckData.available &&
            data.email === emailToCheck
          ) {
            return false;
          }
          return true;
        },
        {
          message:
            "A user with this email already exists. Please use a different email.",
          path: ["email"],
        }
      );

      // Username availability refinement
      schema = schema.refine(
        (data) => {
          if (
            usernameCheckData &&
            !usernameCheckData.available &&
            data.username === usernameToCheck
          ) {
            return false;
          }
          return true;
        },
        {
          message:
            "This skill gap tag is already taken. Please choose another one.",
          path: ["username"],
        }
      );

      // Phone availability refinement
      schema = schema.refine(
        (data) => {
          if (
            phoneCheckData &&
            !phoneCheckData.available &&
            data.phoneNumber === phoneToCheck
          ) {
            return false;
          }
          return true;
        },
        {
          message:
            "This phone number is already registered. Please use another one.",
          path: ["phoneNumber"],
        }
      );

      return zodResolver(schema);
    }, [
      emailCheckData,
      emailToCheck,
      usernameCheckData,
      usernameToCheck,
      phoneCheckData,
      phoneToCheck,
    ]),
    mode: "onBlur",
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      username: "",
      country: "Nigeria",
      callingCode: "234",
      phoneNumber: "",
      password: "",
      confirmPassword: "",
    },
  });

  const selectedCountry = watch("country");

  React.useEffect(() => {
    if (emailCheckData !== undefined && emailToCheck) {
      trigger("email");
    }
  }, [emailCheckData, emailToCheck, trigger]);

  React.useEffect(() => {
    if (usernameCheckData !== undefined && usernameToCheck) {
      trigger("username");
    }
  }, [usernameCheckData, usernameToCheck, trigger]);

  React.useEffect(() => {
    if (phoneCheckData !== undefined && phoneToCheck) {
      trigger("phoneNumber");
    }
  }, [phoneCheckData, phoneToCheck, trigger]);

  useFocusEffect(
    useCallback(() => {
      reset();
      setProfileImage(null);
      setEmailToCheck("");
    }, [reset])
  );

  const onSelectCountry = (country: Country) => {
    setCountryCode(country.cca2);
    setValue("country", country.name as string);
    setValue("callingCode", country.callingCode[0]);
    setShowCountryPicker(false);
  };

  const onSubmit = async (data: SignupFormData) => {
    try {
      await signup({
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        username: data.username,
        country: data.country,
        phoneNumber: data.phoneNumber,
        password: data.password,
        confirmPassword: data.confirmPassword,
        profileImage: profileImage?.fileObject,
      });

      // If signup succeeds, perform auto-login
      const loginSuccess = await login({
        email: data.email,
        password: data.password,
      });

      if (loginSuccess.success) {
        Router.push("/(tabs)/auth/createPin");
      }
    } catch (err: any) {
      // Errors are handled by mutation onError callbacks.
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme == false ? "#fff" : "#141414" }]}>
      <StatusBar
        backgroundColor={theme === false ? "#fff" : "#141414"}
        barStyle={theme === false ? "dark-content" : "light-content"}
      />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => Router.back()} style={styles.backButton}>
          <ChevronLeftIcon size={28} color={theme == false ? "#000" : "#fff"} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme == false ? "#000" : "#fff" }]}>Create Account</Text>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
        >
          {/* Profile Image */}
          <View style={styles.imagePickerContainer}>
            <CustomImagePicker onImageSelected={setProfileImage}>
              <View style={[styles.profileImageWrapper, { backgroundColor: theme == false ? "#F2F4F7" : "#8F8F8F", borderColor: theme == false ? "#D0D5DD" : "#8F8F8F" }]}>
                {profileImage?.uri ? (
                  <Image source={{ uri: profileImage.uri }} style={styles.profileImage} />
                ) : (
                  <Image source={require("@/assets/images/no-image.png")} style={styles.profileImage} />
                )}
              </View>
            </CustomImagePicker>
            <Text style={[styles.addPhotoText, { color: theme == false ? "#667085" : "#fff" }]}>Add Profile Image</Text>
          </View>

          {/* First Name */}
          <View style={styles.fieldContainer}>
            <Label>First Name</Label>
            <Controller
              control={control}
              name="firstName"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input
                  placeholder="Enter your first name"
                  onChangeText={onChange}
                  onBlur={onBlur}
                  value={value}
                  error={errors.firstName?.message}
                />
              )}
            />
          </View>

          {/* Last Name */}
          <View style={styles.fieldContainer}>
            <Label>Last Name</Label>
            <Controller
              control={control}
              name="lastName"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input
                  placeholder="Enter your last name"
                  onChangeText={onChange}
                  onBlur={onBlur}
                  value={value}
                  error={errors.lastName?.message}
                />
              )}
            />
          </View>

          {/* Email */}
          <View style={styles.fieldContainer}>
            <Label>Email</Label>
            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input
                  placeholder="Enter your email address"
                  keyboardType="email-address"
                  onChangeText={onChange}
                  onBlur={async () => {
                    onBlur();
                    if (value) {
                      setEmailToCheck(value);
                    }
                  }}
                  value={value}
                  error={errors.email?.message}
                />
              )}
            />
          </View>

          {/* Skill Gap Tag (Username) */}
          <View style={styles.fieldContainer}>
            <Label>Skill Gap Tag</Label>
            <Controller
              control={control}
              name="username"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input
                  placeholder="Enter skill gap tag"
                  onChangeText={onChange}
                  onBlur={() => {
                    onBlur();
                    if (value) {
                      setUsernameToCheck(value);
                    }
                  }}
                  value={value}
                  error={errors.username?.message}
                />
              )}
            />
          </View>

          {/* Region (Country) */}
          <View style={styles.fieldContainer}>
            <Label>Region (Country)</Label>
            <TouchableOpacity
              onPress={() => setShowCountryPicker(true)}
              style={[
                styles.countrySelector,
                errors.country && { borderColor: "#F04438" },
              ]}
            >
              <View style={styles.countryInfo}>
                <CountryPicker
                  {...{
                    countryCode,
                    withFilter: true,
                    withFlag: true,
                    withCountryNameButton: false,
                    onSelect: onSelectCountry,
                    visible: showCountryPicker,
                    preferredCountries: ["NG"],
                    onClose: () => setShowCountryPicker(false),
                  }}
                />
                <Text style={[styles.countryText, { color: theme == false ? "#000" : "#fff" }]}>{selectedCountry || "Select Country"}</Text>
              </View>
              <ChevronDownIcon size={20} color={theme == false ? "#000" : "#fff"} />
            </TouchableOpacity>
            {errors.country && (
              <Text style={styles.errorText}>{errors.country.message}</Text>
            )}
          </View>

          {/* Phone Number */}
          <View style={styles.fieldContainer}>
            <Label>Phone Number</Label>
            <Controller
              control={control}
              name="phoneNumber"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input
                  placeholder="(+234) xx xxx xxx xx"
                  onChangeText={onChange}
                  onBlur={() => {
                    onBlur();
                    if (value) {
                      setPhoneToCheck(value);
                    }
                  }}
                  value={value}
                  error={errors.phoneNumber?.message}
                />
              )}
            />
          </View>

          {/* Password */}
          <View style={styles.fieldContainer}>
            <Label>Password</Label>
            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, onBlur, value } }) => (
                <PasswordTextBox
                  placeholder="Enter your password"
                  onChangeText={onChange}
                  onBlur={onBlur}
                  value={value}
                  error={errors.password?.message}
                />
              )}
            />
            {!errors.password && (
              <Text style={styles.passwordHint}>
                At least 8-12 characters with uppercase, lowercase, number and special character
              </Text>
            )}
          </View>

          {/* Confirm Password */}
          <View style={styles.fieldContainer}>
            <Label>Confirm Password</Label>
            <Controller
              control={control}
              name="confirmPassword"
              render={({ field: { onChange, onBlur, value } }) => (
                <PasswordTextBox
                  placeholder="Confirm your password"
                  onChangeText={onChange}
                  onBlur={onBlur}
                  value={value}
                  error={errors.confirmPassword?.message}
                />
              )}
            />
          </View>

          <TouchableOpacity
            onPress={handleSubmit(onSubmit)}
            disabled={isLoading}
            style={styles.signupButton}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.signupButtonText}>Sign up</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

export default SignUp;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: Platform.OS === "ios" ? 50 : 20,
  },
  header: {
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    marginBottom: 10,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    marginTop: 10,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  fieldContainer: {
    marginBottom: 16,
  },
  countrySelector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#D0D5DD",
    borderRadius: 24,
    height: hp("6%"),
    paddingHorizontal: 12,
    marginTop: 8,
  },
  countryInfo: {
    flexDirection: "row",
    alignItems: "center",
  },
  countryText: {
    marginLeft: 8,
    fontSize: 14,
    // color: "#000",
  },
  passwordHint: {
    fontSize: 12,
    color: "#8F8F8F",
    marginTop: 8,
    paddingLeft: 4,
  },
  signupButton: {
    backgroundColor: "#1D9BF0",
    borderRadius: 100,
    height: hp("7%"),
    justifyContent: "center",
    alignItems: "center",
    marginTop: 20,
  },
  signupButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  errorText: {
    color: "#F04438",
    fontSize: 12,
    marginTop: 4,
    paddingLeft: 12,
  },
  imagePickerContainer: {
    alignItems: "center",
    marginBottom: 24,
  },
  profileImageWrapper: {
    width: 100,
    height: 100,
    borderRadius: 50,
    // backgroundColor: "#F2F4F7",
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    // borderColor: "#D0D5DD",
  },
  profileImage: {
    width: "100%",
    height: "100%",
  },
  addPhotoText: {
    marginTop: 8,
    fontSize: 14,
    // color: "#667085",
  },
});
