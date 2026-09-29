import React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal,
  Image,
  ActivityIndicator,
  TouchableWithoutFeedback,
} from "react-native";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import { useTheme } from "@/hooks/useThemeContext";
import { formatNaira } from "@/utitlity/currency";
import {
  heightPercentageToDP as hp,
  widthPercentageToDP as wp,
} from "react-native-responsive-screen";
import PreviewIcon from "@/assets/icons/preview.svg"

interface IPreviewDetail {
  label: string;
  value: string;
}

interface TransactionPreviewProps {
  type: "withdraw" | "transfer";
  amount: number;
  details: IPreviewDetail[];
  /**
   * WR-07: the authoritative figures from the server response, shown on the
   * success sheet. The pre-confirmation `details` are a client-side estimate
   * built from a possibly-stale settings cache, so the real transferred
   * amounts have to be displayed from the response instead.
   */
  settlementDetails?: IPreviewDetail[];
  onConfirm: () => void;
  isLoading: boolean;
  transactionStatus: any; // Using any to match existing logic which might return result objects or string
  onDone: () => void;
  onBack: () => void;
}

const TransactionPreview = ({
  type,
  amount,
  details,
  settlementDetails,
  onConfirm,
  isLoading,
  transactionStatus,
  onDone,
  onBack,
}: TransactionPreviewProps) => {
  const { theme } = useTheme();
  const isDark = theme !== false;

  const depositDarkImg =
    transactionStatus === "Failed" ? (
      <Image source={require("@/assets/icons/depositFailedDark.png")} />
    ) : (
      <Image source={require("@/assets/icons/depositSuccessDark.png")} />
    );

  const depositLightImg =
    transactionStatus === "Failed" ? (
      <Image source={require("@/assets/icons/depositFailedLight.png")} />
    ) : (
      <Image source={require("@/assets/icons/depositSuccessLight.png")} />
    );

  return (
    <ScrollView showsVerticalScrollIndicator={false}>
      <View style={{ justifyContent: "center", paddingBottom: 40 }}>
        <View>
          <TouchableOpacity
            onPress={onBack}
            style={{
              padding: 8,
            }}
          >
            <ChevronLeftIcon size={24} color={isDark ? "#FFFFFF" : "#111827"} />
          </TouchableOpacity>
        </View>

        <View
          style={{
            backgroundColor: isDark ? "#1D1F20" : "#FFFFFF",
            padding: 20,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            alignItems: "center",
            width: wp("90%"),
            alignSelf: "center",
            marginTop: 100,
            paddingBottom: 30,
            borderColor: isDark ? "#27292B" : "#F5F5F7",
            borderWidth: isDark ? 0 : 1,
            borderBottomWidth: 0,
            elevation: 1,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 4,
          }}
        >
          <View style={{ position: "relative", height: 0, bottom: 75 }}>
            <PreviewIcon />
          </View>

          <Text
            style={{
              fontSize: 16,
              fontWeight: "bold",
              color: isDark ? "#FFFFFF" : "#111827",
              marginBottom: 4,
              paddingTop: 40,
            }}
          >
            Preview Transaction
          </Text>

          <Text
            style={{
              fontSize: 12,
              color: "#8F8F8F",
              textAlign: "center",
              paddingTop: 5,
            }}
          >
            You want to {type} {formatNaira(amount)} from your account
          </Text>
        </View>

        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: "#8F8F8F",
            borderStyle: "dashed",
            width: wp("90%"),
            alignSelf: "center",
            zIndex: 10,
          }}
        />

        <View
          style={{
            marginTop: 32,
            backgroundColor: isDark ? "#1D1F20" : "#FFFFFF",
            paddingVertical: 20,
            borderBottomRightRadius: 24,
            borderBottomLeftRadius: 24,
            width: wp("90%"),
            alignSelf: "center",
            borderColor: isDark ? "#27292B" : "#F5F5F7",
            borderWidth: isDark ? 0 : 1,
            borderTopWidth: 0,
            elevation: 1,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 4,
          }}
        >
          <View style={{ width: "90%", alignSelf: "center" }}>
            <Text
              style={{
                color: isDark ? "#FFFFFF" : "#020B12",
                fontSize: 14,
                fontWeight: "500",
                marginBottom: 12,
                // paddingTop: 10,
              }}
            >
              Transaction Details
            </Text>
            <View style={{ marginTop: 12 }}>
              {details.map((item, index) => {
                if (!item.value) return null;
                return (
                  <View
                    key={index}
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      marginBottom: 8,
                    }}
                  >
                    <Text
                      style={{
                        color: isDark ? "#8F8F8F" : "#8F8F8F",
                        fontSize: 12,
                      }}
                    >
                      {item.label}
                    </Text>
                    <Text
                      numberOfLines={2}
                      style={{
                        color: isDark ? "#FFFFFF" : "#8F8F8F",
                        fontSize: 12,
                        fontWeight: "500",
                        textAlign: "right",
                        maxWidth: wp("50%"),
                      }}
                    >
                      {item.value}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>

        <TouchableOpacity
          onPress={onConfirm}
          disabled={isLoading}
          style={{
            width: wp("90%"),
            height: hp("7%"),
            borderRadius: 100,
            backgroundColor: "#1D9BF0",
            justifyContent: "center",
            alignItems: "center",
            alignSelf: "center",
            marginTop: 40,
          }}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Text
              style={{
                color: "#FFF",
                fontSize: 14,
                fontWeight: "500",
              }}
            >
              Confirm Transaction
            </Text>
          )}
        </TouchableOpacity>
      </View>

      <Modal
        visible={transactionStatus !== null}
        transparent
        animationType="slide"
        onRequestClose={onDone}
      >
        <TouchableWithoutFeedback onPress={onDone}>
          <View
            style={{
              flex: 1,
              justifyContent: "flex-end",
              backgroundColor: "rgba(0,0,0,0.5)",
            }}
          >
            <TouchableWithoutFeedback>
              <View
                style={{
                  width: "100%",
                  backgroundColor: isDark ? "#020B12" : "#FAFAFA",
                  borderTopLeftRadius: 32,
                  borderTopRightRadius: 32,
                  paddingBottom: 50,
                  paddingTop: 30,
                  alignItems: "center",
                }}
              >
                <View style={{ width: "90%", alignItems: "center" }}>
                  <View style={{ alignItems: "center", marginBottom: 24 }}>
                    {!isDark ? depositLightImg : depositDarkImg}
                  </View>
                  <Text
                    style={{
                      fontSize: 24,
                      fontWeight: "700",
                      color: isDark ? "#FFFFFF" : "#020B12",
                      marginBottom: 12,
                    }}
                  >
                    {transactionStatus === "Failed" ? "Oops!" : "Congratulations"}
                  </Text>
                  <Text
                    style={{
                      fontSize: 16,
                      color: isDark ? "#8F8F8F" : "#020B12",
                      marginBottom: 40,
                      textAlign: "center",
                    }}
                  >
                    {transactionStatus === "Failed"
                      ? "Your transaction was not successful"
                      : `Your ${type.toLowerCase()} was successful`}
                  </Text>
                  {/* WR-07: show the server's authoritative fee/net, not the
                      client-side preview estimate. */}
                  {transactionStatus !== "Failed" &&
                    !!settlementDetails &&
                    settlementDetails.length > 0 && (
                      <View
                        style={{
                          width: "100%",
                          backgroundColor: isDark ? "#1D1F20" : "#FFFFFF",
                          borderRadius: 16,
                          padding: 16,
                          marginBottom: 32,
                          borderColor: isDark ? "#27292B" : "#F5F5F7",
                          borderWidth: isDark ? 0 : 1,
                        }}
                      >
                        {settlementDetails.map((item, index) => (
                          <View
                            key={index}
                            style={{
                              flexDirection: "row",
                              justifyContent: "space-between",
                              marginBottom: index === settlementDetails.length - 1 ? 0 : 10,
                            }}
                          >
                            <Text
                              style={{
                                color: "#8F8F8F",
                                fontSize: 13,
                              }}
                            >
                              {item.label}
                            </Text>
                            <Text
                              numberOfLines={1}
                              style={{
                                color: isDark ? "#FFFFFF" : "#020B12",
                                fontSize: 13,
                                fontWeight: "600",
                                textAlign: "right",
                                maxWidth: wp("55%"),
                              }}
                            >
                              {item.value}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}
                  <TouchableOpacity
                    onPress={onDone}
                    style={{
                      backgroundColor: "#1D9BF0",
                      borderRadius: 100,
                      height: hp("7%"),
                      justifyContent: "center",
                      alignItems: "center",
                      width: "100%",
                    }}
                  >
                    <Text
                      style={{
                        color: "#ffffff",
                        fontSize: 16,
                        fontWeight: "600",
                      }}
                    >
                      Done
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </ScrollView>
  );
};

export default TransactionPreview;