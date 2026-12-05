import { ActivityIndicator, Image, Modal, Text, TouchableOpacity, TouchableWithoutFeedback, View } from "react-native";
import { Router } from "@/services/router";
import { BlurView } from "expo-blur";
import { useTheme } from "@/hooks/useThemeContext";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import { formatDateDisplay } from "@/services/generateRandomHexNumber";
import { getSignedAmount } from "@/services/formValidation";
import { useTransactionDetails } from "@/hooks/api/queries/useTransactionDetails";
import { useUserContext } from "@/hooks/useAppContext";
import React from "react";
import SuccessDark from "@/assets/icons/success-dark.svg";
import PendingDark from "@/assets/icons/pending-dark.svg";
import FailedDark from "@/assets/icons/failed-dark.svg";
import SuccessLight from "@/assets/icons/success-light.svg";
import PendingLight from "@/assets/icons/pending-light.svg";
import FailedLight from "@/assets/icons/failed-light.svg";

interface IReceiptProps {
    showReceipt: boolean;
    setShowReceipt: (showReceipt: boolean) => void;
    searchTransactionId: string | null;
    setLocalSelectedTransaction: (transaction: any) => void;
    selectedTransaction: any;
}

const Receipt: React.FC<IReceiptProps> = ({
    showReceipt,
    setShowReceipt,
    searchTransactionId,
    setLocalSelectedTransaction,
    selectedTransaction,
}) => {
    const { theme } = useTheme();
    const { user: currentUser } = useUserContext();

    const { data: deepLinkTransaction, isLoading: detailsLoading } =
        useTransactionDetails(
          searchTransactionId ? String(searchTransactionId) : null
        );

    const effectiveTransaction = selectedTransaction || deepLinkTransaction;
    const amountResult = getSignedAmount(effectiveTransaction?.amount ?? 0);

    const selectedStatus = (
        effectiveTransaction?.status ||
        ""
    ).toLowerCase();
    const isSelectedSuccessful =
        selectedStatus === "successful" || selectedStatus === "success";
    const isSelectedPending = selectedStatus === "pending";

    const lightStateImg = isSelectedSuccessful ? (
        <SuccessLight />
    ) : isSelectedPending ? (
        <PendingLight />
    ) : (
        <FailedLight />
    );
    const darkStateImg = isSelectedSuccessful ? (
        <SuccessDark />
    ) : isSelectedPending ? (
        <PendingDark />
    ) : (
        <FailedDark />
    );

    const stateColor = isSelectedSuccessful
    ? "#2A9D0D"
    : isSelectedPending
    ? "#DBBC1C"
    : "#FB5631";
    
    const statusText = isSelectedSuccessful
    ? "Transaction Successful"
    : isSelectedPending
    ? "Transaction Pending"
    : "Transaction Failed";

    const selectedAction = effectiveTransaction?.metadata?.action as string | undefined;

    const isTransfer = effectiveTransaction?.type === "transfer";
    const isWithdrawal = effectiveTransaction?.type === "withdrawal";
    const isDeposit = effectiveTransaction?.type === "deposit";
    const isContest = effectiveTransaction?.type?.includes("contest") || ["STARTED_CONTEST", "JOINED_CONTEST", "WON_CONTEST", "LOST_CONTEST", "CANCELLED_CONTEST"].includes(selectedAction || "");

    const isInternalSender = isTransfer && effectiveTransaction?.senderId === currentUser?.id;
    const isInternalReceiver = isTransfer && effectiveTransaction?.receiverId === currentUser?.id;

    const getDisplayType = () => {
        if (isWithdrawal) return 'Withdrawal';
        if (isDeposit) return 'Deposit';
        if (effectiveTransaction?.type === 'escrow_hold') return 'Contest Entry';
        if (effectiveTransaction?.type === 'escrow_refund') return 'Contest Refund';
        if (effectiveTransaction?.type === 'settlement') return 'Contest Payout';
        if (isTransfer) {
            if (isInternalSender) return 'Transfer Sent';
            if (isInternalReceiver) return 'Transfer Received';
            return 'Transfer';
        }
        return effectiveTransaction?.type;
    };
    const displayType = getDisplayType();

    const isOutflow = isWithdrawal || 
                      effectiveTransaction?.type === 'escrow_hold' || 
                      ["STARTED_CONTEST", "JOINED_CONTEST", "LOST_CONTEST"].includes(selectedAction || "") ||
                      isInternalSender;

    const getNarrative = (status: string) => {
        const typeStr = displayType;
        const amountStr = `₦${amountResult.amount}`;
        const verb = status === "successful" || status === "success" ? "was successful" : status === "pending" ? "is processing" : "was not successful";
        
        let recipientStr = "";
        if (isWithdrawal) {
            recipientStr = effectiveTransaction?.accountName ? `to ${effectiveTransaction.accountName}` : '';
        } else if (isTransfer) {
            if (isInternalSender) {
                const name = effectiveTransaction?.receiver?.username || effectiveTransaction?.receiver?.firstname || "User";
                recipientStr = `to @${name}`;
            } else if (isInternalReceiver) {
                const name = effectiveTransaction?.sender?.username || effectiveTransaction?.sender?.firstname || "User";
                recipientStr = `from @${name}`;
            }
        }

        return `${typeStr} of ${amountStr} ${recipientStr} ${verb}`.trim();
    };

    const narrative = getNarrative(selectedStatus);

    const amountColor = isOutflow ? "#FB5631" : "#2A9D0D";
    const displayAmount = `${isOutflow ? '-' : '+'}₦${amountResult.amount}`;

    return (
        <Modal
            visible={showReceipt || searchTransactionId != null}
            transparent
            animationType="slide"
            onRequestClose={() => {
                setShowReceipt(false);
                setLocalSelectedTransaction(null);
                Router.setParams({ transactionId: undefined });
            }}
            >
            <TouchableWithoutFeedback>
                <View style={{ height: "100%" }}>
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
                    <View
                        style={{
                        position: "absolute",
                        width: "100%",
                        bottom: 0,
                        backgroundColor: !theme ? "#FAFAFA" : "#141414",
                        }}
                    >
                        <View
                        style={{
                            height: 60,
                            borderTopLeftRadius: 20,
                            borderTopRightRadius: 20,
                            justifyContent: "center",
                            backgroundColor: !theme ? "#F8F8F8" : "#1D1F20",
                        }}
                        >
                        <View
                        style={{
                            flexDirection: "row",
                            alignItems: "center",
                            width: "60%",
                            justifyContent: "space-between",
                        }}
                        >
                            <View>
                            <TouchableOpacity
                                onPress={() => {
                                setShowReceipt(false);
                                setLocalSelectedTransaction(null);
                                Router.setParams({ transactionId: undefined });
                                }}
                                style={{
                                width: 0,
                                borderRadius: 9999,
                                paddingLeft: 10,
                                }}
                            >
                                <ChevronLeftIcon
                                size={25}
                                color={!theme ? "#292D32" : "#ffffff"}
                                />
                            </TouchableOpacity>
                            </View>
    
                                <Text
                                    style={{
                                        fontSize: 16,
                                    fontWeight: 600,
                                        color: `${!theme ? "#000000" : "#ffffff"}`,
                                    }}
                                    >
                                    Payment Receipt
                                </Text>
                        </View>
                        </View>
                        <View
                        style={{
                            marginTop: "8%",
                            width: "90%",
                            margin: "auto",
                            position: "relative",
                            minHeight: 500,
                        }}
                        >
                        <View
                            style={{
                            backgroundColor:
                                theme === false ? "#FFFFFF" : "#1D1F20",
                            width: "95%",
                            margin: "auto",
                            position: "relative",
                            paddingBottom: 30,
                            borderRadius: 15,
                            }}
                        >
                            <View
                            style={{
                                position: "absolute",
                                bottom: "97%",
                                alignItems: "center",
                                width: "100%",
                            }}
                            >
                            {theme === false ? lightStateImg : darkStateImg}
                            </View>
    
                            {/* Intro / status line with loading guard */}
                            <View
                            style={{
                                width: "90%",
                                marginHorizontal: "auto",
                                marginTop: 100,
                            }}
                            >
                            {searchTransactionId &&
                            detailsLoading &&
                            !effectiveTransaction ? (
                                <View
                                style={{ alignItems: "center", paddingVertical: 8 }}
                                >
                                <ActivityIndicator />
                                <Text
                                    style={{
                                    color: "#8F8F8F",
                                    fontSize: 12,
                                    marginTop: 8,
                                    }}
                                >
                                    Fetching receipt…
                                </Text>
                                </View>
                            ) : (
                                <View>
                                    <Text
                                        style={{
                                            color: theme === false ? "#000000" : "#ffffff",
                                            textAlign: "center",
                                            fontSize: 18,
                                            fontWeight: "700",
                                            marginBottom: 8
                                        }}
                                    >
                                        {statusText}
                                    </Text>
                                    <Text
                                        style={{
                                            color: theme === false ? "#8F8F8F" : "#fff",
                                            textAlign: "center",
                                            fontSize: 14,
                                            fontWeight: "500",
                                        }}
                                    >
                                        {narrative}
                                    </Text>
                                </View>
                            )}
                            </View>
    
                            <View
                            style={{
                                borderTopWidth: 1,
                                borderTopColor: "#4B5563",
                                borderStyle: "dashed",
                                marginTop: 24,
                            }}
                            />
    
                            <View style={{ width: "95%", marginHorizontal: "auto" }}>
                            <Text
                                style={{
                                color: theme === false ? "#020B12" : "#FFFFFF",
                                fontSize: 16,
                                fontWeight: "600",
                                marginBottom: 16,
                                paddingTop: 20,
                                }}
                            >
                                Transaction Details
                            </Text>
    
                            {detailsLoading && !effectiveTransaction ? (
                                <View style={{ paddingVertical: 8 }}>
                                <ActivityIndicator />
                                </View>
                            ) : (
                                <View style={{ marginTop: 4 }}>
                                {[
                                    {
                                        label: isWithdrawal ? "Recipient Details" : isInternalSender ? "Transfer To" : "Transfer From",
                                        value: isWithdrawal ? effectiveTransaction?.accountName : 
                                               isInternalSender ? `@${effectiveTransaction?.receiver?.username || effectiveTransaction?.receiver?.firstname}` :
                                               `@${effectiveTransaction?.sender?.username || effectiveTransaction?.sender?.firstname}`,
                                        subValue: isWithdrawal && effectiveTransaction?.bankName ? `${effectiveTransaction.bankName} | ${effectiveTransaction.accountNumber || ''}` : 
                                                  isTransfer ? (isInternalSender ? effectiveTransaction?.receiver?.firstname : effectiveTransaction?.sender?.firstname) : '',
                                        hidden: (!isWithdrawal && !isTransfer) || isDeposit || isContest
                                    },
                                    {
                                        label: "Transaction Type",
                                        value: displayType,
                                    },
                                    {
                                        label: "Transaction Number",
                                        value: effectiveTransaction?.paymentReference || effectiveTransaction?.id,
                                    },
                                    {
                                        label: "Transaction Date",
                                        value: formatDateDisplay(
                                        effectiveTransaction?.timestamp ||
                                            ""
                                        ),
                                    },
                                    {
                                        label: "Payment Status",
                                        value: isSelectedSuccessful ? "Successful" : isSelectedPending ? "Pending" : "Not Successful",
                                    },
                                    {
                                        label: "Amount",
                                        value: displayAmount,
                                    },
                                ].map((item, index) => {
                                    if (item.hidden || (!item.value && !item.subValue) || item.value === "undefined") return <React.Fragment key={index}></React.Fragment>;
                                    return (
                                    <View
                                        key={index}
                                        style={{
                                            flexDirection: "row",
                                            justifyContent: "space-between",
                                            marginBottom: 16,
                                            alignItems: 'flex-start'
                                        }}
                                    >
                                        <Text
                                        style={{
                                            color: '#8F8F8F',
                                            fontSize: 13,
                                            flex: 1
                                        }}
                                        >
                                        {item.label}
                                        </Text>
                                        <View style={{ flex: 1.5, alignItems: 'flex-end' }}>
                                            <Text
                                                numberOfLines={1}
                                                style={{
                                                    textTransform: "capitalize",
                                                    color:
                                                    item.label === "Amount"
                                                        ? amountColor
                                                        : item.label === "Payment Status"
                                                        ? `${stateColor}`
                                                        : theme === false ? "#020B12" : "#ffffff",
                                                    fontSize: 13,
                                                    fontWeight: '500',
                                                    textAlign: "right",
                                                }}
                                            >
                                                {item.value}
                                            </Text>
                                            {item.subValue ? (
                                                <Text style={{ color: '#8F8F8F', fontSize: 11, marginTop: 4 }}>
                                                    {item.subValue}
                                                </Text>
                                            ) : null}
                                        </View>
                                    </View>
                                    );
                                })}
                                </View>
                            )}
                            </View>
                        </View>
                        </View>
                    </View>
                    </TouchableWithoutFeedback>
                </BlurView>
                </View>
            </TouchableWithoutFeedback>
            </Modal>
    )
}

export default Receipt;
