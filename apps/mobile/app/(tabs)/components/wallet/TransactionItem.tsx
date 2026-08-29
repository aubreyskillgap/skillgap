import React from "react";
import { View, Text, TouchableOpacity, Image } from "react-native";
import { useTheme } from "@/hooks/useThemeContext";
import { formatNaira } from "@/utitlity/currency";
import { formatDateDisplay } from "@/services/generateRandomHexNumber";
import { ITransaction } from "@/services/transaction";
import { getSignedAmount } from "@/services/formValidation";
import { useUserContext } from "@/hooks/useAppContext";
import { Ionicons } from "@expo/vector-icons";

interface TransactionItemProps {
  item: ITransaction;
  onPress: (item: ITransaction) => void;
}

const TransactionItem: React.FC<TransactionItemProps> = ({ item, onPress }) => {
  const { theme } = useTheme();
  const isDark = theme !== false;
  const { user: currentUser } = useUserContext();

  const itemStatus = (item.status || "").toLowerCase();
  const isSuccessful = itemStatus === "successful" || itemStatus === "success";
  const isPending = itemStatus === "pending";

  const action = item.metadata?.action as string | undefined;

  // Determine if it's an internal P2P transfer
  const isTransfer = item.type === "transfer";
  const isSender = isTransfer && item.senderId === currentUser?.id;
  const isReceiver = isTransfer && item.receiverId === currentUser?.id;

  // Derive inflow/outflow
  const isOutflow = 
    item.type === "withdrawal" || 
    item.type === "escrow_hold" || 
    action === "STARTED_CONTEST" || 
    action === "JOINED_CONTEST" || 
    action === "LOST_CONTEST" ||
    (isTransfer && isSender);

  // Derive a human-readable header
  const getHeader = () => {
    if (item.type === "withdrawal") return item.bankName || "Withdrawal";
    if (item.type === "deposit") return "Deposit";
    if (action === "STARTED_CONTEST") return "Started a Contest";
    if (action === "JOINED_CONTEST") return "Joined a Contest";
    if (action === "WON_CONTEST") return "Won a Contest";
    if (action === "LOST_CONTEST") return "Lost Contest";
    if (action === "CANCELLED_CONTEST") return "Contest Cancelled";
    if (item.type === "escrow_hold") return "Contest Entry";
    if (item.type === "escrow_refund") return "Contest Refund";
    if (item.type === "settlement") return "Contest Payout";
    
    if (isTransfer) {
      if (isSender) {
        const recipientName = item.receiver?.username || item.receiver?.firstname || "User";
        return `Transfer to @${recipientName}`;
      } else if (isReceiver) {
        const senderName = item.sender?.username || item.sender?.firstname || "User";
        return `Transfer from @${senderName}`;
      }
      return "Transfer";
    }
    
    return item.type || "Transaction";
  };
  const header = getHeader();

  // Derive a human-readable sub-header
  const getSubHeader = () => {
    if (item.type === "withdrawal") return item.accountName;
    if (item.type === "deposit") return item.bankName;
    const game = item.metadata?.game as string | undefined;
    const category = item.metadata?.category as string | undefined;
    if (game) return game;
    if (category) return category;
    return undefined;
  };
  const subHeader = getSubHeader();

  const amountResult = getSignedAmount(item.amount);

  const iconSource = 
    item.type === "withdrawal" 
    ? require("@/assets/icons/received.png") 
    : item.type === "escrow_hold" || 
    action === "STARTED_CONTEST" || 
    action === "JOINED_CONTEST" || 
    action === "LOST_CONTEST" 
    ? require("@/assets/icons/Send.png")
    : require("@/assets/icons/arrow-down.png");


  // Determine colors and icons based on transaction type and action
  let iconBgColor = isDark ? "#27292B" : "#F3F9FF";
  let amountColor = isOutflow ? "#FB5631" : "#2A9D0D";
  let iconName: any = isOutflow ? "arrow-up" : "arrow-down";
  let iconColor = isOutflow ? "#FB5631" : "#2A9D0D";

  if (item.type === "withdrawal") {
    iconBgColor = isDark ? "#1A365D" : "#E7F4FD";
    amountColor = "#1D9BF0";
    iconName = "arrow-up";
    iconColor = "#1D9BF0";
  } else if (
    item.type === "deposit" || 
    item.type === "settlement" ||
    item.type === "escrow_refund" ||
    action === "WON_CONTEST" || 
    (isTransfer && isReceiver)
  ) {
    iconBgColor = isDark ? "#1B391B" : "#E2FEE6";
    amountColor = "#2A9D0D";
    iconName = "arrow-down";
    iconColor = "#2A9D0D";
  } else if (
    (isTransfer && isSender) ||
    action === "JOINED_CONTEST" ||
    action === "STARTED_CONTEST" ||
    item.type === "escrow_hold"
  ) {
    iconBgColor = isDark ? "#3D1A1A" : "#FFEEEB";
    amountColor = "#FB5631";
    iconName = "arrow-up";
    iconColor = "#FB5631";
  }

  const statusBgColor = isDark 
    ? "#27292B" 
    : isSuccessful ? "#E2FEE6" : isPending ? "#FDFAED" : "#FFEEEB";
  
  const statusTextColor = isSuccessful ? "#2A9D0D" : isPending ? "#DBBC1C" : "#FB5631";

  return (
    <TouchableOpacity
      onPress={() => onPress(item)}
      style={{ 
        flexDirection: "row", 
        paddingVertical: 12, 
        paddingHorizontal: 4,
        alignItems: "center",
        borderBottomWidth: 1,
        borderBottomColor: isDark ? "#27292B" : "#F3F4F6"
      }}
    >
      <View style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: iconBgColor,
        justifyContent: "center",
        alignItems: "center",
        marginRight: 12,
      }}>
        <Ionicons name={iconName} size={20} color={iconColor} />
      </View>

      {/* Details Column */}
      <View style={{ flex: 1 }}>
        <Text style={{ 
          fontSize: 14, 
          fontWeight: "500", 
          color: isDark ? "#FFFFFF" : "#020B12",
        }}>
          {header}
          {subHeader ? `, ${subHeader}` : ""}
        </Text>
        <Text style={{ 
          fontSize: 12, 
          color: "#8F8F8F", 
          marginTop: 2 
        }}>
          {formatDateDisplay(item.timestamp || "")}
        </Text>
      </View>

      {/* Amount & Status Column */}
      <View style={{ alignItems: "flex-end" }}>
        <Text style={{ 
          fontSize: 14, 
          fontWeight: "500", 
          color: amountColor,
          marginBottom: 4
        }}>
          {isOutflow ? "-" : "+"}{formatNaira(item.amount)}
        </Text>
        <View style={{
          paddingHorizontal: 8,
          paddingVertical: 2,
          borderRadius: 12,
          backgroundColor: statusBgColor,
        }}>
          <Text style={{ 
            fontSize: 10, 
            fontWeight: "600", 
            color: statusTextColor,
            fontStyle: "italic"
          }}>
            {isSuccessful ? "Successful" : isPending ? "Pending" : "Failed"}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default TransactionItem;
