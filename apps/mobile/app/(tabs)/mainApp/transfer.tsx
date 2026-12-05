import React, { useState } from "react";
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from "react-native";
import PageContainer from "@/components/Containers";
import { useTheme } from "@/hooks/useThemeContext";
import { Router } from "@/services/router";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import { useUserContext } from "@/hooks/useAppContext";
import { formatNaira } from "@/utitlity/currency";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import Input from "@/components/ui/Input";
import TransactionPreview from "@/app/(tabs)/components/wallet/preview";
import {
  heightPercentageToDP as hp,
  widthPercentageToDP as wp,
} from "react-native-responsive-screen";
import { useInternalTransfer } from "@/hooks/api/mutations/useInternalTransfer";
import { useDebounce } from "@/hooks/useDebounce";
import { useSearchUsers } from "@/hooks/api/queries/useSearchUsers";
import { IOtherUserRecord } from "@/services/user";
import { Ionicons } from "@expo/vector-icons";

const transferSchema = z.object({
  recipientTag: z.string().min(3, "Please enter a valid SkillGap Tag"),
  amount: z.number().min(1, "Please enter a valid amount"),
});

type TransferFormData = z.infer<typeof transferSchema>;

const TransferScreen = () => {
  const { theme } = useTheme();
  const isDark = theme !== false;
  const { user, transactionInfo } = useUserContext();
  const [showPreview, setShowPreview] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<any>(null);
  const [recipientResolve, setRecipientResolve] = useState<IOtherUserRecord | null>(null);

  // Search state — drives the live dropdown
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedQuery = useDebounce(searchQuery, 400);
  const { data: searchResults = [], isLoading: isSearching } = useSearchUsers(debouncedQuery);
  const filteredResults = searchResults.filter((u) => u.id !== user?.id);

  const { mutate: internalTransfer, isPending: isLoading } = useInternalTransfer();

  const {
    control,
    handleSubmit,
    watch,
    setError,
    clearErrors,
    setValue,
    reset,
    formState: { errors },
  } = useForm<TransferFormData>({
    resolver: zodResolver(transferSchema),
    defaultValues: {
      recipientTag: "",
      amount: 0,
    },
  });

  const amount = watch("amount");

  const handleSelectRecipient = (selected: IOtherUserRecord) => {
    if (selected.username === user?.username) {
      setError("recipientTag", { message: "You cannot transfer to yourself" });
      return;
    }
    clearErrors("recipientTag");
    setRecipientResolve(selected);
    setValue("recipientTag", `@${selected.username}`);
    setSearchQuery(""); // collapse the dropdown
  };

  const handleTagChange = (val: string) => {
    // If the user edits the field after a selection, reset the resolved recipient
    if (recipientResolve) {
      setRecipientResolve(null);
    }
    setSearchQuery(val);
  };

  const onPreviewTransfer = (data: TransferFormData) => {
    if (!recipientResolve) {
      setError("recipientTag", { message: "Please select a valid recipient from the list" });
      return;
    }
    if (transactionInfo) {
      if (data.amount < transactionInfo.minTransfer) {
        setError("amount", { message: `Minimum transfer is ${formatNaira(transactionInfo.minTransfer)}` });
        return;
      }
      if (data.amount > transactionInfo.maxTransfer) {
        setError("amount", { message: `Maximum transfer is ${formatNaira(transactionInfo.maxTransfer)}` });
        return;
      }
    }
    setShowPreview(true);
  };

  const initiateTransfer = () => {
    internalTransfer(
      {
        recipientId: recipientResolve!.id,
        amount: watch("amount"),
      },
      {
        onSuccess: () => {
          setTransactionStatus("Success");
        },
        onError: (error: any) => {
          setTransactionStatus("Failed");
          console.error("Transfer failed:", error);
        },
      }
    );
  };

  const handleTransactionDone = () => {
    const wasSuccess = transactionStatus === "Success";
    if (wasSuccess) {
      setTransactionStatus(null);
      setShowPreview(false);
      setRecipientResolve(null);
      reset();
      setSearchQuery("");
      Router.push("/(tabs)/mainApp/wallet");
    }
  };

  return (
    <PageContainer backgroundColor={isDark ? "#141414" : "#FAFAFA"}>
      {showPreview ? (
        <TransactionPreview
          type="transfer"
          amount={watch("amount")}
          isLoading={isLoading}
          transactionStatus={transactionStatus}
          onConfirm={initiateTransfer}
          onDone={handleTransactionDone}
          onBack={() => setShowPreview(false)}
          details={[
            { 
              label: "Recipient Name", 
              value: recipientResolve ? `${recipientResolve.firstname} ${recipientResolve.lastname}` : watch("recipientTag") 
            },
            { 
              label: "Recipient Tag", 
              value: recipientResolve ? `@${recipientResolve.username}` : watch("recipientTag") 
            },
            { label: "Transaction Type", value: "Transfer" },
            { label: "Amount", value: formatNaira(watch("amount")) },
            ...((transactionInfo as any)?.transferFeePercentage > 0
              ? [
                  {
                    label: "Fee",
                    value: `${(transactionInfo as any).transferFeePercentage}%`,
                  },
                ]
              : []),
          ]}
        />
      ) : (
        <ScrollView style={{ flex: 1, marginBottom: 2 }}>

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
            Transfer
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

        <View style={{ paddingHorizontal: 16, marginTop: 20 }}>
          <View
            style={{
              backgroundColor: theme == false ? "#ffffff" : "#1D1F20",
              borderColor: theme == false ? "#E7F4FD" : "#27292B",
              borderWidth: 1,
              borderRadius: 8,
              padding: 20,
            }}
          >
            <Text
              style={{
                fontSize: 14,
                fontWeight: "500",
                color: isDark ? "#FFFFFF" : "#020B12",
                marginBottom: 8,
                marginLeft: 4,
              }}
            >
              User Skill Gap Tag
            </Text>
            <Controller
              control={control}
              name="recipientTag"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input
                  placeholder="@qubigs"
                  value={value}
                  onBlur={onBlur}
                  onChangeText={(val) => {
                    onChange(val);
                    handleTagChange(val);
                  }}
                  error={errors.recipientTag?.message}
                  icon={<Ionicons name="search" size={18} color="#8F8F8F" />}
                />
              )}
            />

            {/* Search loading indicator */}
            {isSearching && searchQuery.length > 0 && !recipientResolve && (
              <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8, marginLeft: 4 }}>
                <ActivityIndicator size="small" color="#1D9BF0" />
                <Text style={{ color: "#8F8F8F", fontSize: 12, marginLeft: 8 }}>
                  Searching...
                </Text>
              </View>
            )}

            {/* Live search results dropdown */}
            {searchQuery.length > 0 && !recipientResolve && filteredResults.map((u) => (
              <TouchableOpacity
                key={u.id}
                onPress={() => handleSelectRecipient(u)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  backgroundColor: isDark ? "#1a2a3a" : "#EEF6FF",
                  padding: 12,
                  borderRadius: 8,
                  marginTop: 6,
                  borderWidth: 1,
                  borderColor: isDark ? "#2a3a4a" : "#BFE0FB",
                }}
              >
                <View>
                  <Text style={{ color: isDark ? "#fff" : "#020B12", fontWeight: "600", fontSize: 14 }}>
                    {u.firstname} {u.lastname}
                  </Text>
                  <Text style={{ color: "#8F8F8F", fontSize: 12 }}>@{u.username}</Text>
                </View>
                <Ionicons name="add-circle" size={22} color="#1D9BF0" />
              </TouchableOpacity>
            ))}

            {/* Confirmed recipient card */}
            {recipientResolve && (
              <View 
                style={{ 
                  backgroundColor: theme === false ? "#F0F9FF" : "#1a365d", 
                  padding: 12, 
                  borderRadius: 12, 
                  marginTop: 12,
                  borderWidth: 1,
                  borderColor: "#1D9BF0",
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <View>
                  <Text style={{ color: theme === false ? "#1D9BF0" : "#FFF", fontSize: 14, fontWeight: "600" }}>
                    {recipientResolve.firstname} {recipientResolve.lastname}
                  </Text>
                  <Text style={{ color: "#8F8F8F", fontSize: 12 }}>
                    @{recipientResolve.username}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    setRecipientResolve(null);
                    setValue("recipientTag", "");
                    setSearchQuery("");
                  }}
                >
                  <Ionicons name="close-circle" size={22} color="#8F8F8F" />
                </TouchableOpacity>
              </View>
            )}

            <Text
              style={{
                fontSize: 14,
                fontWeight: "500",
                color: isDark ? "#FFFFFF" : "#020B12",
                marginBottom: 8,
                marginLeft: 4,
                marginTop: 20,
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
                  error={errors.amount?.message}
                />
              )}
            />
            {(transactionInfo as any)?.transferFeePercentage > 0 && (
              <View style={{ marginTop: 12, marginLeft: 4 }}>
                <Text
                  style={{
                    fontSize: 12,
                    color: "#1D9BF0",
                    fontStyle: "italic",
                  }}
                >
                  Fee: {transactionInfo?.transferFeePercentage ?? 0}%
                </Text>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
                  <Text style={{ fontSize: 11, color: "#8F8F8F", fontStyle: "italic" }}>
                    Min: {formatNaira(transactionInfo?.minTransfer ?? 100)}
                  </Text>
                  <Text style={{ fontSize: 11, color: "#8F8F8F", fontStyle: "italic" }}>
                    Max: {formatNaira(transactionInfo?.maxTransfer ?? 500000)}
                  </Text>
                </View>
              </View>
            )}
          </View>

          <TouchableOpacity
            onPress={handleSubmit(onPreviewTransfer)}
            disabled={isLoading}
            style={{
              width: wp("90%"),
              height: hp("7%"),
              borderRadius: 100,
              backgroundColor: theme == false ? "#E7F4FD" : "#1D9BF0",
              justifyContent: "center",
              alignItems: "center",
              alignSelf: "center",
              marginTop: 40,
            }}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text
                style={{
                  color: theme == false ? "#1D9BF0" : "#fff",
                  fontSize: 16,
                  fontWeight: "600",
                }}
              >
                Preview
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
      )}

    </PageContainer>
  );
};

export default TransferScreen;
