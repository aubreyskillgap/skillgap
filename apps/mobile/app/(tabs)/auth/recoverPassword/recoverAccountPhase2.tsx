import { recovery } from "@/services/authSession";
import { useForgotPassword } from "@/hooks/api/mutations/useForgotPassword";
import { useVerifyOtp } from "@/hooks/api/mutations/useVerifyOtp";
import { ToastBox } from "@/services/toast";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import OTPTextInput from "react-native-otp-textinput";
import {
  heightPercentageToDP as hp,
  widthPercentageToDP as wp,
} from "react-native-responsive-screen";
import { IRecoverAccount } from ".";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@/hooks/useThemeContext";

const INITIAL_TIME = 60;
const RecoverAccountPhase2 = ({ next, back }: IRecoverAccount) => {
  const [otp, setOtp] = useState("");
  const [secondsRemaining, setSecondsRemaining] = useState(INITIAL_TIME);
  const [showResend, setShowResend] = useState(false);
  const [startTimer, setStartTimer] = useState(true);
  const [email] = useState(recovery.email ?? "");
  const [isInvalid, setIsInvalid] = useState(false);

  const { theme } = useTheme();

  const { mutate: verifyOtp, isPending: otpLoader } = useVerifyOtp();
  const { mutate: resendOtp } = useForgotPassword();

  const maskEmail = (email: string) => {
    if (!email) return "";
    const [name, domain] = email.split("@");
    if (!domain) return email;
    if (name.length <= 2) return `${name}***@${domain}`;
    return `${name.substring(0, 2)}*******${name.substring(
      name.length - 2
    )}@${domain}`;
  };

  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60);
    const seconds = time % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(
      2,
      "0"
    )}`;
  };

  useEffect(() => {
    if (!startTimer) return; // Timer only starts when `startTimer` is true

    if (secondsRemaining <= 0) {
      setShowResend(true);
      return;
    }

    const interval = setInterval(() => {
      setSecondsRemaining((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [secondsRemaining, startTimer]);

  const handleVerifyOtp = () => {
    setIsInvalid(false);
    verifyOtp(otp, {
      onSuccess: () => {
        next();
      },
      onError: (err: any) => {
        setIsInvalid(true);
        ToastBox("error", err.message || "Verification failed");
      },
    });
  };

  const handleResend = () => {
    setSecondsRemaining(60);
    setShowResend(false);
    setIsInvalid(false);

    resendOtp(email);
  };

  const styles = StyleSheet.create({
    container: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 10,
    },
    etaText: {
      fontSize: 16,
      fontWeight: "bold",
      color: "gray",
      marginRight: 10,
    },
    timerText: {
      fontSize: 16,
      fontWeight: "bold",
      color: "#000000",
    },
    resendContainer: {
      flexDirection: "row",
      alignItems: "center",
    },
    errorText: {
      fontSize: 16,
      color: "gray",
    },
    resendText: {
      fontSize: 16,
      marginLeft: 4,
      color: "#1D9BF0",
      fontWeight: "bold",
      textDecorationLine: "underline",
    },
    otpInput: {
      width: wp("12%"),
      height: hp("6.5%"),
      fontSize: wp("4%"),
      borderRadius: wp("2%"),
      textAlign: "center",
      borderWidth: isInvalid ? 1 : 1,
      borderColor: isInvalid ? "#F04438" : "#FAFAFA",
      color: theme == false ? "#344054" : "#fff",
      elevation: 0,
      shadowOpacity: 0,
    },
  });

  return (
    <SafeAreaView
      style={{
        paddingTop: 40,
        flex: 1,
        backgroundColor: theme == false ? "#fff" : "#141414",
      }}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{
          flex: 1,
          paddingHorizontal: 16,
          paddingTop: 40,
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
            fontSize: 24, // text-2xl
            marginBottom: 12, // mb-3 = 3 * 4
            fontWeight: "600", // font-semibold
            color: theme == false ? "#020B12" : "#fff",
          }}
        >
          Recover Account
        </Text>
        <Text
          style={{
            color: theme == false ? "#000000" : "#8F8F8F",
            fontSize: 14, // text-sm
          }}
        >
          Input OTP that was sent to{" "}
        </Text>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <Text
            style={{
              color: theme == false ? "#000000" : "#8F8F8F",
              fontSize: 14,
              fontWeight: "700",
            }}
          >
            {maskEmail(email).toLowerCase()} {' '}
          </Text>
          <Text
            style={{
              color: theme == false ? "#000000" : "#8F8F8F",
              fontSize: 14,
            }}
          >
            check your email account
          </Text>
        </View>
        <View
          style={{
            width: wp("90%"),
            alignSelf: "center",
            marginTop: 16, // mt-4 = 4 * 4
          }}
        >
          <OTPTextInput
            handleTextChange={(text) => {
              setOtp(text);
              if (isInvalid) setIsInvalid(false);
            }}
            containerStyle={{
              justifyContent: "space-evenly",
              marginBottom: hp("2%"),
              width: wp("90%"),
              alignSelf: "center",
            }}
            textInputStyle={styles.otpInput as any}
            inputCount={6}
            tintColor= "#338AF3"
          />
        </View>

        <View style={styles.container}>
          {!showResend ? (
            <>
              <Text style={styles.etaText}>ETA</Text>
              <Text style={[styles.timerText, { color: theme == false ? "#000000" : "#8F8F8F" }]}>
                {formatTime(secondsRemaining)}
              </Text>
            </>
          ) : (
            <View style={styles.resendContainer}>
              <Text style={styles.errorText}>Did not get the email?</Text>
              <TouchableOpacity onPress={handleResend}>
                <Text style={styles.resendText}>Resend</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <TouchableOpacity
          onPress={handleVerifyOtp}
          disabled={otp.length < 6 || otpLoader}
          style={{
            width: "99%",
            height: 56,
            borderRadius: 100,
            padding: 10,
            backgroundColor: !(otp.length < 6 || otpLoader) ? "#1D9BF0" : "#8F8F8F",
            flexDirection: "row",
            justifyContent: "center",
            alignItems: "center",
            alignSelf: "center",
            marginTop: 24,
          }}
        >
          {otpLoader ? (
            <ActivityIndicator size={30} color="#ffffff" />
          ) : (
            <Text
              style={{
                color: theme == false ? "#ffffff" : "#141414",
                fontSize: 14,
              }}
            >
              Verify OTP
            </Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

export default RecoverAccountPhase2;
