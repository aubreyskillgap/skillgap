import PageContainer from "@/components/Containers";
import { useUserContext } from "@/hooks/useAppContext";
import { useTheme } from "@/hooks/useThemeContext";
import { Logger } from "@/services/logger";
import { Router } from "@/services/router";
import { ToastBox } from "@/services/toast";
import {
  IAccountResolve,
  IBank,
  ITransaction,
  IBankAccount,
  Transaction,
} from "@/services/transaction";
import { formatMoney } from "@/utitlity/string";
import { formatNaira, estimateWithdrawalFee } from "@/utitlity/currency";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { useFocusEffect } from "expo-router";
import { useCallback, useState, useEffect } from "react";
import { useResolveAccount } from "@/hooks/api/mutations/useResolveAccount";
import { useInitiateWithdrawal } from "@/hooks/api/mutations/useInitiateWithdrawal";
import { useSavedAccounts } from "@/hooks/api/queries/useSavedAccounts";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import {
  heightPercentageToDP as hp,
  widthPercentageToDP as wp,
} from "react-native-responsive-screen";
import { User } from "@/services/user";
import Banks from "@/components/tabs-ui/banks";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import Input from "@/components/ui/Input";
import TransactionPreview from "./preview";

const withdrawalSchema = z.object({
  bank: z.any().refine((val) => val !== null, { message: "Please select a bank" }),
  accountNumber: z.string().length(10, "Account number must be 10 digits"),
  accountName: z.string().min(3, "Account name is required").optional(),
  amount: z.number().min(1, "Please enter a valid amount"),
});

type WithdrawalFormData = z.infer<typeof withdrawalSchema>;

const Withdraw = () => {
  const { theme } = useTheme();
  const { user, transactionInfo } = useUserContext();

  const [showBanks, setShowBanks] = useState<boolean>(false);
  const [resolve, setResolve] = useState<IAccountResolve | null>(null);
  const [showPreview, setShowPreview] = useState<boolean>(false);
  const [saveAccount, setSaveAccount] = useState<boolean>(true);
  const [transaction, setTransaction] = useState<
    ITransaction | "Failed" | null
  >(null);
  // WR-04: one idempotency key per confirmation, owned by component state so a
  // retried submit replays the SAME key instead of minting a fresh one per call.
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    getValues,
    setError,
    clearErrors,
    reset,
    formState: { errors },
  } = useForm<WithdrawalFormData>({
    resolver: zodResolver(withdrawalSchema),
    defaultValues: {
      bank: null,
      accountNumber: "",
      accountName: "",
      amount: 0,
    },
  });

  const selectedBank = watch("bank");
  const accountNumber = watch("accountNumber");
  const accountName = watch("accountName");
  const withdrawAmount = watch("amount");

  const resolveMutation = useResolveAccount();
  const withdrawalMutation = useInitiateWithdrawal();
  const { data: savedAccounts, refetch: refetchSaved } = useSavedAccounts();

  const isResolving = resolveMutation.isPending;
  const isWithdrawing = withdrawalMutation.isPending;
  const isLoading = isResolving || isWithdrawing;

  const currency = formatMoney(user?.balance ?? 0);
  const maxLimit = transactionInfo?.maxWithdrawalAmount ?? 500000;
  const minLimit = transactionInfo?.minWithdrawalAmount ?? 1000;

  const maxWithdrawalAmountFormatted = formatMoney(maxLimit);
  const minWithdrawalAmountFormatted = formatMoney(minLimit);

  // Withdrawal fee/net preview (D-02/D-03/D-04). WR-06: this is an ESTIMATE
  // from the possibly-stale `transactionInfo` cache, computed in integer kobo
  // so it cannot round a half-way fee the way the old float copy-paste did.
  // The server recomputes it authoritatively and returns the real `fee` /
  // `netAmount`, which the success sheet displays (WR-07).
  const previewGross = resolve?.amount || 0;
  const withdrawFeeType = transactionInfo?.withdrawFeeType ?? "percentage";
  const withdrawFeeRate = transactionInfo?.withdrawFeePercentage ?? 0;
  const { fee: previewFee, net: previewNet } = estimateWithdrawalFee(
    previewGross,
    withdrawFeeRate,
    withdrawFeeType
  );

  // WR-07: mirror the server's D-03 guards so the confirmation sheet can never
  // disclose a fee that swallows the gross or a net below the minimum (which
  // the server would reject with a 400 anyway).
  const previewInvalid = previewFee >= previewGross || previewNet < minLimit;

  useFocusEffect(
    useCallback(() => {
      reset({
        bank: null,
        accountNumber: "",
        amount: 0,
      });
      setResolve(null);
      setShowPreview(false);
      setTransaction(null);
      // WR-01: a fresh visit starts a new withdrawal; drop any retained key.
      setIdempotencyKey(null);
    }, [reset])
  );

  const onBankSelected = (newBank: IBank) => {
    if (!newBank) return;

    setShowBanks(false);
    if (selectedBank && selectedBank.id === newBank.id) return;

    setValue("bank", newBank);
    setValue("accountNumber", "");
    setResolve(null);
    setShowPreview(false);
    clearErrors("bank");
  };

  const resolveBank = async () => {
    if (isResolving) return;
    const values = getValues();
    if (!values.bank || values.accountNumber.length !== 10) return;

    resolveMutation.mutate(
      {
        accountNumber: values.accountNumber,
        bankCode: values.bank.code,
      },
      {
        onSuccess: (result) => {
          if (!result) {
            setError("accountNumber", { message: "Could not resolve account" });
            setResolve(null);
            return;
          }

          // Check if resolution was unsupported (empty account name but no error)
          const isResolutionUnsupported = result.resolution_status === 'unsupported' || !result.account_name;
          
          if (isResolutionUnsupported) {
            // Resolution is not supported for this bank
            // Allow user to proceed by manually entering account name
            console.log('Account resolution unsupported for this bank - user must provide name');
            
            // Pre-fill account name with user's first and last name
            const userFullName = user?.firstname && user?.lastname 
              ? `${user.firstname} ${user.lastname}`.trim()
              : user?.firstname || user?.lastname || '';
            
            setValue('accountName', userFullName);
            
            // Show info message to user
            ToastBox("info", result.message || "Account verification not available for this bank. Please verify the account name below.");
            
            // Allow proceeding without resolved name - user will input/edit it
            setResolve({
              ...result,
              amount: values.amount,
              bankId: values.bank.id,
              bankName: values.bank.name,
              bankCode: values.bank.code,
              accountName: userFullName, // Pre-filled with user's name
              accountNumber: values.accountNumber,
              resolution_status: 'unsupported',
            });
            clearErrors("accountNumber");
            return;
          }

          // Resolution succeeded - use resolved account name
          setResolve({
            ...result,
            amount: values.amount,
            bankId: values.bank.id,
            bankName: values.bank.name,
            bankCode: values.bank.code,
            accountName: result.account_name,
            accountNumber: result.account_number,
            resolution_status: 'resolved',
          });
          clearErrors("accountNumber");
        },
        onError: (error: any) => {
          // This is a REAL error (account not found, invalid details, etc.)
          const errorMessage = error?.response?.data?.message || error?.message || "Account resolution failed";
          setError("accountNumber", { message: errorMessage });
          setResolve(null);
        },
      }
    );
  };

  const handleBlur = () => {
    if (selectedBank && accountNumber.length === 10) {
      resolveBank();
    }
  };

  const selectSavedAccount = (acc: IBankAccount) => {
    setValue("bank", {
      id: 0,
      name: acc.bankName,
      code: acc.bankCode,
      slug: "",
      active: true,
    });
    setValue("accountNumber", acc.accountNumber);
    // Trigger resolution to show the info card
    setTimeout(() => resolveBank(), 100);
  };

  const onShowPreview = (data: WithdrawalFormData) => {
    if (data.amount > (user?.balance ?? 0)) {
      setError("amount", { message: "Insufficient balance" });
      return;
    }
    if (transactionInfo) {
      if (data.amount < transactionInfo.minWithdrawalAmount) {
        setError("amount", { message: `Min withdrawal is ${formatNaira(transactionInfo.minWithdrawalAmount)}` });
        return;
      }
      if (data.amount > transactionInfo.maxWithdrawalAmount) {
        setError("amount", { message: `Max withdrawal is ${formatNaira(transactionInfo.maxWithdrawalAmount)}` });
        return;
      }
    }

    if (!resolve) {
      resolveBank();
      return;
    }

    // WR-07: apply the same D-03 guards the server does, BEFORE showing the
    // confirmation sheet, so the user is never shown a negative "You receive"
    // or a net below the minimum for a fee rate the server would reject.
    const estimate = estimateWithdrawalFee(
      data.amount,
      transactionInfo?.withdrawFeePercentage ?? 0,
      transactionInfo?.withdrawFeeType ?? "percentage"
    );
    if (estimate.fee >= data.amount) {
      setError("amount", { message: "This amount is too small after fees" });
      return;
    }
    if (estimate.net < (transactionInfo?.minWithdrawalAmount ?? minLimit)) {
      setError("amount", {
        message: `Net amount must be at least ${formatNaira(
          transactionInfo?.minWithdrawalAmount ?? minLimit
        )}`,
      });
      return;
    }

    setResolve({ ...resolve, amount: data.amount });
    // WR-04: mint exactly ONE key when the confirmation is opened and keep it
    // in state. Every retry of the confirm action reuses this key, so the server
    // resolves it to the withdrawal that already exists instead of minting a
    // second live Paystack transfer for the same money.
    setIdempotencyKey(`wd-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);
    setShowPreview(true);
  };

  const initiateWithdrawal = async () => {
    if (!resolve || !selectedBank) return;
    // WR-04: belt-and-braces against a double tap while a request is in flight.
    if (withdrawalMutation.isPending) return;
    // Defensive: the fee settings can change between the preview and the
    // confirm. Never fire a withdrawal the preview itself would reject.
    if (previewInvalid) {
      setError("amount", { message: "Fee settings changed. Please review the amount" });
      return;
    }
    // WR-04: the key is owned by this confirmation; there is nothing to submit
    // before the confirmation sets one.
    if (!idempotencyKey) return;

    // Determine account name: use resolved name if available, otherwise empty string
    // Backend will handle empty names with a fallback strategy
    const finalAccountName = resolve.account_name || resolve.accountName || "";
    
    console.log('🔍 MOBILE - Initiating withdrawal');
    console.log('├─ Account name:', finalAccountName || '[EMPTY - will use backend fallback]');
    console.log('├─ Account number:', resolve.account_number || resolve.accountNumber);
    console.log('└─ Resolution status:', resolve.resolution_status || 'unknown');

    withdrawalMutation.mutate(
      {
        amount: resolve.amount || 0,
        bankCode: selectedBank.code,
        accountNumber: resolve.account_number || resolve.accountNumber || "",
        accountName: finalAccountName, // Can be empty - backend will handle it
        saveAccount: saveAccount,
        bankName: selectedBank.name,
        idempotencyKey,
      },
      {
        onSuccess: (result) => {
          if (!result) {
            // Defensive: no payload means the withdrawal cannot be confirmed.
            // Keep the key so a retry replays the same request instead of
            // minting a second one.
            setTransaction("Failed");
            return;
          }
          // WR-04: the confirmation is settled; the next one gets a new key.
          setIdempotencyKey(null);
          // WR-07: the server recomputes fee/net authoritatively. Keep them on
          // the response so the success sheet can show what was ACTUALLY
          // charged and sent, rather than the client-side preview estimate.
          setTransaction({
            ...result,
            fee: result.fee ?? 0,
            netAmount: result.netAmount ?? 0,
          });
          refetchSaved();
        },
        onError: (error: any) => {
          console.log("Withdrawal Mutation Failed:", error);
          if (error.response) {
             console.log("Withdrawal Mutation Server Error Data:", error.response.data);
          } else if (error.message) {
             console.log("Withdrawal Mutation Error Message:", error.message);
          }
          // WR-01: RETAIN the key. A transport error or an indeterminate gateway
          // failure may already have created the withdrawal server-side, so
          // clearing the key here made the Confirm button a silent no-op (the
          // `if (!idempotencyKey) return` guard swallowed the tap) and re-minting
          // risked a double submit. Retrying with the SAME key replays the
          // original request and cannot move money twice. `onBack` and screen
          // focus clear the key to deliberately start a fresh withdrawal.
          setTransaction("Failed");
        },
      }
    );
  };

  const handleTransactionDone = () => {
    if (transaction === null || transaction === "Failed") {
      // WR-01: acknowledging a failure keeps the confirmation open with its
      // retained idempotency key, so tapping Confirm again replays the same
      // request (no dead button, no double submit). Leaving via `onBack` clears
      // the key to start a fresh withdrawal.
      setTransaction(null);
      return;
    }

    setResolve(null);
    setShowPreview(false);
    setTransaction(null);

    // route to transactions page
    // TODO : replace this with route to view this transaction
    Router.push("/(tabs)/mainApp/all-transactions");
  };

  return (
    <PageContainer backgroundColor={theme === false ? "#FAFAFA" : "#141414"}>
      {showPreview && resolve ? (
        <TransactionPreview
          type="withdraw"
          amount={resolve.amount || 0}
          isLoading={isLoading}
          transactionStatus={transaction}
          onConfirm={initiateWithdrawal}
          onDone={handleTransactionDone}
          onBack={() => {
            // WR-01: abandoning the confirmation clears the key so the next
            // preview mints a fresh one instead of replaying this attempt.
            setIdempotencyKey(null);
            setShowPreview(false);
          }}
          settlementDetails={
            transaction && transaction !== "Failed"
              ? [
                  { label: "Amount", value: formatNaira(transaction.amount || 0) },
                  { label: "Fee", value: formatNaira(transaction.fee ?? 0) },
                  { label: "You receive", value: formatNaira(transaction.netAmount ?? 0) },
                ]
              : undefined
          }
          details={[
            {
              label: "Account Name",
              value: resolve.account_name || resolve.accountName || "",
            },
            {
              label: "Account Number",
              value: resolve.account_number || resolve.accountNumber || "",
            },
            { label: "Bank Name", value: selectedBank?.name || "" },
            {
              label: "Amount",
              value: formatNaira(resolve.amount || 0),
            },
            { label: "Fee (estimated)", value: formatNaira(previewFee) },
            { label: "You receive (estimated)", value: formatNaira(previewNet) },
          ]}
        />
      ) : (
        <ScrollView
          style={{
            marginBottom: 2,
          }}
        >
          <View style={{ position: "absolute", top: 0, left: 12 }}>
            <TouchableOpacity
              onPress={() => {
                Router.back();
              }}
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
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "5%",
              width: "89%",
              margin: "auto",
              marginTop: 20,
            }}
          >
            <Text
              style={{
                fontSize: 18,
                fontWeight: "700",
                color: theme === false ? "#020B12" : "#ffffff",
                paddingTop: 30,
              }}
            >
              Withdraw
            </Text>
            <View>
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

          {savedAccounts && savedAccounts.length > 0 && (
            <View style={{ width: "90%", marginHorizontal: "auto", marginBottom: 20 }}>
              <Text style={{ color: "#8F8F8F", fontSize: 14, marginBottom: 10 }}>
                Saved Accounts
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {savedAccounts.map((acc) => (
                  <TouchableOpacity
                    key={acc.id}
                    onPress={() => selectSavedAccount(acc)}
                    style={{
                      backgroundColor: theme === false ? "#FFFFFF" : "#1D1F20",
                      padding: 12,
                      borderRadius: 12,
                      marginRight: 10,
                      width: 150,
                      borderWidth: accountNumber === acc.accountNumber ? 1 : 0,
                      borderColor: "#1D9BF0",
                    }}
                  >
                    <Text numberOfLines={1} style={{ color: theme === false ? "#020B12" : "#FFF", fontSize: 12, fontWeight: "600" }}>
                      {acc.accountName}
                    </Text>
                    <Text style={{ color: "#8F8F8F", fontSize: 10 }}>
                      {acc.bankName}
                    </Text>
                    <Text style={{ color: "#8F8F8F", fontSize: 10 }}>
                      {acc.accountNumber}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          <View
            style={{
              backgroundColor: theme === false ? "#ffffff" : "#1D1F20",
              borderColor: theme === false ? "#E7F4FD" : "#27292B",
              borderWidth: 1,
              borderRadius: 8,
              width: "90%",
              marginLeft: "auto",
              marginRight: "auto",
              padding: 15,
              marginTop: 20,
            }}
          >
            <View style={{ marginBottom: 20 }}>
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "600",
                  color: theme === false ? "#020B12" : "#fff",
                  marginBottom: 8,
                }}
              >
                Bank Name
              </Text>
              <TouchableOpacity
                style={{
                  backgroundColor: theme === false ? "#F5F5F5" : "#27292B",
                  flexDirection: "row",
                  alignItems: "center",
                  borderRadius: 40,
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  justifyContent: "space-between",
                  borderWidth: errors.bank ? 1 : 0,
                  borderColor: "#ef4444",
                }}
                onPress={() => setShowBanks(!showBanks)}
              >
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Ionicons name="business" size={16} color="#A3A3A3" />
                  <Text
                    style={{
                      color: "#A3A3A3",
                      marginLeft: 8,
                      fontSize: 14,
                      textTransform: "capitalize",
                    }}
                  >
                    {selectedBank?.name ?? "Select Bank"}
                  </Text>
                </View>

                <Ionicons name="chevron-down" size={16} color="#A3A3A3" />
              </TouchableOpacity>
              {errors.bank && (
                <Text style={{ color: "#ef4444", fontSize: 12, marginLeft: 8, marginTop: 4 }}>
                  {errors.bank.message?.toString()}
                </Text>
              )}
            </View>

            <View style={{ marginBottom: 20 }}>
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "600",
                  color: theme === false ? "#020B12" : "#fff",
                  marginBottom: 8,
                }}
              >
                Account Number
              </Text>

              <Controller
                control={control}
                name="accountNumber"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input 
                    placeholder="Enter account number"
                    value={value}
                    onChangeText={(val) => {
                      onChange(val);
                      if (val.length === 10 && selectedBank) {
                        resolveBank();
                      }
                    }}
                    onBlur={() => {
                      onBlur();
                      handleBlur();
                    }}
                    keyboardType="numeric"
                    maxLength={10}
                  />
                )}
              />
              {errors.accountNumber && (
                <Text style={{ color: "#ef4444", fontSize: 12, marginLeft: 8, marginTop: 4 }}>
                  {errors.accountNumber.message}
                </Text>
              )}

              {isResolving && (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, marginLeft: 8 }}>
                  <ActivityIndicator size="small" color="#1D9BF0" />
                  <Text style={{ color: "#8F8F8F", fontSize: 12, marginLeft: 8 }}>
                    Verifying account...
                  </Text>
                </View>
              )}

              {resolve && (
                <View 
                  style={{ 
                    backgroundColor: theme === false ? "#F0F9FF" : "#1a365d", 
                    padding: 12, 
                    borderRadius: 12, 
                    marginTop: 12,
                    borderWidth: 1,
                    borderColor: "#1D9BF0"
                  }}
                >
                  <Text style={{ color: theme === false ? "#1D9BF0" : "#FFF", fontSize: 12, fontWeight: "500", marginTop: 4 }}>
                    {resolve.accountName || "Account verified"}
                  </Text>
                </View>
              )}

              {/* Show account name input if resolution was unsupported */}
              {resolve && resolve.resolution_status === 'unsupported' && (
                <View style={{ marginTop: 15 }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "600",
                      color: theme === false ? "#020B12" : "#fff",
                      marginBottom: 8,
                    }}
                  >
                    Account Name *
                  </Text>
                  <Text style={{ color: "#8F8F8F", fontSize: 12, marginBottom: 8 }}>
                    Verify or edit the account holder name. It should match your bank account name exactly.
                  </Text>
                  <Controller
                    control={control}
                    name="accountName"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <Input 
                        placeholder="Your full name"
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                      />
                    )}
                  />
                  {errors.accountName && (
                    <Text style={{ color: "#ef4444", fontSize: 12, marginLeft: 8, marginTop: 4 }}>
                      {errors.accountName.message}
                    </Text>
                  )}
                </View>
              )}

              <TouchableOpacity 
                onPress={() => setSaveAccount(!saveAccount)}
                style={{ flexDirection: 'row', alignItems: 'center', marginTop: 15, marginLeft: 5 }}
              >
                <Ionicons 
                  name={saveAccount ? "checkbox" : "square-outline"} 
                  size={20} 
                  color={saveAccount ? "#1D9BF0" : "#A3A3A3"} 
                />
                <Text style={{ color: "#A3A3A3", marginLeft: 8, fontSize: 13 }}>
                  Save this account for future use
                </Text>
              </TouchableOpacity>
            </View>

            <View style={{ marginBottom: 10 }}>
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "600",
                  color: theme === false ? "#020B12" : "#fff",
                  marginBottom: 8,
                }}
              >
                Amount
              </Text>

              <Controller
                control={control}
                name="amount"
                render={({ field: { onChange, value } }) => (
                  <Input 
                    placeholder="Enter amount"
                    value={value > 0 ? value.toLocaleString() : ""}
                    onChangeText={(val) => {
                      const cleaned = val.replace(/[^0-9]/g, "");
                      onChange(cleaned === "" ? 0 : parseInt(cleaned, 10));
                    }}
                    keyboardType="numeric"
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
                  marginTop: 10,
                }}
              >
                <Text
                  style={{
                    fontStyle: "italic",
                    fontSize: 11,
                    color: theme === false ? "#1D9BF0" : "#8F8F8F",
                  }}
                >
                  Min: {formatNaira(transactionInfo?.minWithdrawalAmount ?? 1000)}
                </Text>
                <Text
                  style={{
                    fontStyle: "italic",
                    fontSize: 11,
                    color: theme === false ? "#1D9BF0" : "#8F8F8F",
                  }}
                >
                  Max: {formatNaira(transactionInfo?.maxWithdrawalAmount ?? 500000)}
                </Text>
              </View>
            </View>
          </View>

          <TouchableOpacity
            onPress={handleSubmit(onShowPreview)}
            style={{
              width: wp("90%"),
              height: hp("7%"),
              borderRadius: 100,
              padding: 10,
              backgroundColor: "#E7F4FD",
              display: "flex",
              flexDirection: "row",
              justifyContent: "center",
              alignItems: "center",
              marginHorizontal: "auto",
              marginTop: 20,
              marginBottom: 10,
            }}
          >
            <Text
              style={{
                color: "#1D9BF0",
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              {isLoading ? (
                <ActivityIndicator size={30} color={"#ffffff"} />
              ) : (
                "Preview"
              )}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      <Modal
        visible={showBanks}
        transparent
        animationType="slide"
        onRequestClose={() => setShowBanks(false)}
      >
        <TouchableWithoutFeedback>
          <View
            style={{
              height: "100%",
            }}
          >
            <BlurView
              intensity={80}
              tint="systemMaterialDark"
              style={{
                flex: 1,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <TouchableWithoutFeedback>
                <Banks
                  onSelected={onBankSelected}
                  close={() => setShowBanks(false)}
                />
              </TouchableWithoutFeedback>
            </BlurView>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </PageContainer>
  );
};

export default Withdraw;
