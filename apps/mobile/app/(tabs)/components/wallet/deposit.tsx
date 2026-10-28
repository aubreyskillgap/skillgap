import PageContainer from "@/components/Containers";
import { useTheme } from "@/hooks/useThemeContext";
import React, { useCallback, useState, useRef } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { WebView } from "react-native-webview";
import {
  heightPercentageToDP as hp,
  widthPercentageToDP as wp,
} from "react-native-responsive-screen";

import { useUserContext } from "@/hooks/useAppContext";
import { Router } from "@/services/router";
import { formatNaira } from "@/utitlity/currency";
import { BlurView } from "expo-blur";
import { useFocusEffect } from "expo-router";
import { ChevronLeftIcon, XMarkIcon } from "react-native-heroicons/outline";
import { Logger } from "@/services/logger";
import { useInitializeDeposit } from "@/hooks/api/mutations/useInitializeDeposit";
import { useVerifyDeposit } from "@/hooks/api/mutations/useVerifyDeposit";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import Input from "@/components/ui/Input";

const depositSchema = z.object({
  amount: z.number().min(1, "Please enter a valid amount"),
});

type DepositFormData = z.infer<typeof depositSchema>;

const CreateDeposit = () => {
  const { theme } = useTheme();
  const { user, transactionInfo } = useUserContext();

  const [depositStatus, setDepositStatus] = useState<
    "Success" | "Failed" | "Pending" | null
  >(null);
  const [depositError, setDepositError] = useState<string | null>(null);
  
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [currentReference, setCurrentReference] = useState<string | null>(null);
  const verifyingRef = useRef(false);

  const {
    control,
    handleSubmit,
    watch,
    reset: resetForm,
    formState: { errors },
  } = useForm<DepositFormData>({
    resolver: zodResolver(depositSchema),
    defaultValues: {
      amount: 0,
    },
  });

  const amount = watch("amount");

  const initializeMutation = useInitializeDeposit();
  const verifyMutation = useVerifyDeposit();

  const isLoading = initializeMutation.isPending || verifyMutation.isPending;

  const callbackUrl = process.env.EXPO_PUBLIC_PAYSTACK_CALLBACK_URL || "https://skillgap.co/payment-callback";

  const depositDarkImg =
    depositStatus === "Success" || depositStatus === "Pending" ? (
      <Image source={require("@/assets/icons/depositSuccessDark.png")} />
    ) : (
      <Image source={require("@/assets/icons/depositFailedDark.png")} />
    );
  const depositLightImg =
    depositStatus === "Success" || depositStatus === "Pending" ? (
      <Image source={require("@/assets/icons/depositSuccessLight.png")} />
    ) : (
      <Image source={require("@/assets/icons/depositFailedLight.png")} />
    );

  useFocusEffect(
    useCallback(() => {
      resetForm({ amount: 0 });
      setDepositStatus(null);
      setDepositError(null);
      setCheckoutUrl(null);
      setCurrentReference(null);
      verifyingRef.current = false;
      initializeMutation.reset();
      verifyMutation.reset();
    }, [resetForm])
  );

  const initiateDeposit = async (data: DepositFormData) => {
    const minAmount = transactionInfo?.minDepositAmount ?? 1000;
    const maxAmount = transactionInfo?.maxDepositAmount ?? 1000000;

    if (!user || data.amount < minAmount || data.amount > maxAmount || isLoading)
      return;

    setDepositError(null);

    initializeMutation.mutate(
      { email: user.email, amount: data.amount },
      {
        onSuccess: (response) => {
          if (response && response.authorization_url) {
            setCheckoutUrl(response.authorization_url);
            setCurrentReference(response.reference);
            verifyingRef.current = false;
          } else {
            setDepositError("The payment provider did not return a checkout link.");
            setDepositStatus("Failed");
          }
        },
        onError: (error) => {
          Logger.error(error);
          setDepositError(
            error instanceof Error && error.message
              ? error.message
              : "Your transaction could not be initialized."
          );
          setDepositStatus("Failed");
        },
      }
    );
  };

  const closeStatusModal = () => {
    setDepositStatus(null);
    setDepositError(null);
  };

  const verifyPayment = async (reference: string) => {
    setCheckoutUrl(null);
    verifyMutation.mutate(reference, {
      onSuccess: (result) => {
        if (result.success) {
          setDepositStatus("Success");
        } else if (result.status === "pending") {
          setDepositStatus("Pending");
        } else {
          setDepositStatus("Failed");
        }
      },
      onError: (error) => {
        Logger.error(error);
        setDepositStatus("Pending"); // Webhooks will eventually process
      },
      onSettled: () => {
        verifyingRef.current = false;
      },
    });
  };

  const handleShouldStartLoad = (request: any) => {
    const { url } = request;
    
    // Check for callback URL or Paystack close URL
    if (url.startsWith(callbackUrl) || url.includes('standard.paystack.co/close')) {
      if (!verifyingRef.current && currentReference) {
        verifyingRef.current = true;
        verifyPayment(currentReference);
      }
      return false; // Prevent navigation to these URLs
    }
    return true;
  };

  return (
    <PageContainer backgroundColor={theme == false ? "#FAFAFA" : "#131315"}>
      <ScrollView style={{ marginBottom: 2 }}>
        <View style={{ position: "absolute", top: 0, left: 12 }}>
          <TouchableOpacity
            onPress={() => Router.back()}
            style={{
              paddingLeft: 3,
              marginBottom: 24,
              width: 30,
              borderRadius: 9999,
            }}
          >
            <ChevronLeftIcon
              size={25}
              color={theme === false ? "#292D32" : "#fff"}
            />
          </TouchableOpacity>
        </View>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            marginBottom: "1%",
            marginTop: "2%",
            width: "90%",
            margin: "auto",
            alignItems: "center",
          }}
        >
          <Text
            style={{
              fontSize: 16,
              fontWeight: "600",
              color: theme === false ? "#020B12" : "#ffffff",
              paddingTop: 30,
            }}
          >
            Deposit
          </Text>
          <View style={{}}>
            <Text
              style={{
                fontSize: 14,
                color: "#8F8F8F",
                fontWeight: 500,
                textAlign: "right",
              }}
            >
              Balance
            </Text>
            <Text
              numberOfLines={1}
              style={{
                fontSize: 16,
                fontWeight: "600",
                color: theme === false ? "#020B12" : "#ffffff",
                textAlign: "right",
              }}
            >
              {formatNaira(user?.balance ?? 0)}
            </Text>
          </View>
        </View>

        <View
          style={{
            backgroundColor: theme == false ? "#ffffff" : "#1D1F20",
            borderColor: theme == false ? "#E7F4FD" : "#27292B",
            borderWidth: 1,
            borderRadius: 8,
            width: "90%",
            marginLeft: "auto",
            marginRight: "auto",
            padding: 10,
            marginTop: 20,
          }}
        >
          <Text
            style={{
              fontSize: 14,
              fontWeight: "500",
              color: theme === false ? "#020B12" : "#fff",
              marginBottom: 8,
              marginLeft: 8,
              marginTop: 10,
            }}
          >
            Amount
          </Text>

          <Controller
            control={control}
            name="amount"
            render={({ field: { onChange, value } }) => (
              <Input
                placeholder="e.g ₦10,000"
                keyboardType="numeric"
                value={value > 0 ? value.toLocaleString() : ""}
                onChangeText={(val) => {
                  const cleaned = val.replace(/[^0-9]/g, "");
                  onChange(cleaned === "" ? 0 : parseInt(cleaned, 10));
                }}
              />
            )}
          />
          {errors.amount && (
            <Text style={{ color: "#ef4444", fontSize: 12, marginLeft: 8, marginTop: 4 }}>
              {errors.amount.message}
            </Text>
          )}

          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              marginRight: 10,
              columnGap: 3,
              marginTop: 5,
            }}
          >
            <Text
              style={{
                fontStyle: "italic",
                fontSize: 11,
                color: theme === false ? "#1D9BF0" : "#8F8F8F",
              }}
            >
              Min: {formatNaira(transactionInfo?.minDepositAmount ?? 1000)}
            </Text>
            <Text
              style={{
                fontStyle: "italic",
                fontSize: 11,
                color: theme === false ? "#1D9BF0" : "#8F8F8F",
              }}
            >
              Max: {formatNaira(transactionInfo?.maxDepositAmount ?? 1000000)}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={handleSubmit(initiateDeposit)}
          disabled={
            isLoading || 
            amount < (transactionInfo?.minDepositAmount ?? 1000) || 
            amount > (transactionInfo?.maxDepositAmount ?? 1000000)
          }
          style={{
            width: wp("90%"),
            height: hp("7%"),
            borderRadius: 100,
            padding: 10,
            backgroundColor:
              amount >= (transactionInfo?.minDepositAmount ?? 1000) && 
              amount <= (transactionInfo?.maxDepositAmount ?? 1000000)
                ? "#1D9BF0"
                : "#8F8F8F",
            display: "flex",
            flexDirection: "row",
            justifyContent: "center",
            alignItems: "center",
            marginHorizontal: "auto",
            marginTop: 20,
            marginBottom: 10,
          }}
        >
          <Text style={{ color: "#fff", fontSize: 14 }}>
            {isLoading ? (
              <ActivityIndicator size={30} color={"#ffffff"} />
            ) : (
              "Deposit"
            )}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Paystack WebView Modal */}
      <Modal 
        visible={!!checkoutUrl} 
        animationType="slide" 
        transparent={false}
        onRequestClose={() => setCheckoutUrl(null)}
      >
          <View style={{ flex: 1, backgroundColor: theme === false ? "#fff" : "#141414" }}>
              <View style={{ 
                  flexDirection: 'row', 
                  justifyContent: 'space-between', 
                  alignItems: 'center', 
                  paddingHorizontal: 20, 
                  paddingTop: hp('6%'),
                  paddingBottom: 15,
                  backgroundColor: theme === false ? "#FAFAFA" : "#1D1F20"
              }}>
                  <Text style={{ color: theme === false ? "#000" : "#fff", fontSize: 16, fontWeight: '600' }}>Secure Payment</Text>
                  <TouchableOpacity onPress={() => setCheckoutUrl(null)}>
                      <XMarkIcon size={24} color={theme === false ? "#000" : "#fff"} />
                  </TouchableOpacity>
              </View>
              
              <View style={{ flex: 1 }}>
                <WebView
                  source={{ uri: checkoutUrl || "" }}
                  onShouldStartLoadWithRequest={handleShouldStartLoad}
                  javaScriptEnabled={true}
                  domStorageEnabled={true}
                  startInLoadingState={true}
                  renderLoading={() => (
                    <View style={{ position: 'absolute', height: '100%', width: '100%', justifyContent: 'center', alignItems: 'center', backgroundColor: theme === false ? '#fff' : '#141414' }}>
                        <ActivityIndicator size="large" color="#1D9BF0" />
                    </View>
                  )}
                />
              </View>
          </View>
      </Modal>

      {/* Success/Failed Status Modal */}
      <Modal
        // visible={depositStatus !== null}
        visible={depositStatus !== null}
        transparent
        animationType="slide"
        onRequestClose={closeStatusModal}
      >
        <TouchableWithoutFeedback onPress={closeStatusModal}>
          <View
            style={{
              flex: 1,
              justifyContent: "flex-end",
              backgroundColor: "rgba(0,0,0,0.5)",
            }}
          >
            <View
              style={{
                width: "100%",
                backgroundColor: theme === false ? "#FAFAFA" : "#000",
                borderTopLeftRadius: 20,
                borderTopRightRadius: 20,
              }}
            >
              <BlurView
                intensity={80}
                style={{
                  justifyContent: "center",
                  alignItems: "center",
                  paddingBottom: 50,
                  paddingTop: 30,
                }}
              >
                <TouchableWithoutFeedback>
                  <View style={{ alignItems: "center", width: "90%" }}>
                    <View style={{ alignItems: "center", marginBottom: "6%" }}>
                      {theme === false ? depositLightImg : depositDarkImg}
                    </View>
                    <Text
                      style={{
                        fontSize: 20,
                        fontWeight: "600",
                        color: theme === false ? "#000" : "#FFFFFF",
                        paddingBottom: 10,
                      }}
                    >
                      {depositStatus === "Success"
                        ? "Congratulations"
                        : depositStatus === "Pending" 
                        ? "Processing..."
                        : "Oops!"}
                    </Text>
                    <Text
                      style={{
                        fontSize: 16,
                        fontWeight: "600",
                        color: theme === false ? "#4B5563" : "#D1D5DB",
                        paddingBottom: 30,
                        textAlign: 'center'
                      }}
                    >
                      {depositStatus === "Success"
                        ? "Your transaction was successful"
                        : depositStatus === "Pending"
                        ? "We are verifying your payment. Your balance will be updated shortly."
                        : depositError || "Your transaction was not successful"}
                    </Text>
                    <TouchableOpacity
                      onPress={closeStatusModal}
                      style={{
                        alignItems: "center",
                        backgroundColor: "#3B82F6",
                        borderRadius: 16,
                        paddingHorizontal: 12,
                        paddingVertical: 12,
                        justifyContent: "center",
                        width: "90%",
                      }}
                    >
                      <Text
                        style={{
                          color: "#ffffff",
                          fontSize: 14,
                          fontWeight: "600",
                        }}
                      >
                        Done
                      </Text>
                    </TouchableOpacity>
                  </View>
                </TouchableWithoutFeedback>
              </BlurView>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </PageContainer>
  );
};

export default CreateDeposit;
