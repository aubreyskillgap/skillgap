import PageContainer from "@/components/Containers";
import { useUserContext } from "@/hooks/useAppContext";
import { useTheme } from "@/hooks/useThemeContext";
import { Router } from "@/services/router";
import {
  ITransaction,
  TransactionType,
} from "@/services/transaction";
import { formatMoney } from "@/utitlity/string";
import { formatNaira } from "@/utitlity/currency";
import { useCallback, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import {
  FlatList,
  RefreshControl,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import CountryPicker from "react-native-country-picker-modal";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import { YouTubeSkeletonList } from "@/components/tabs-ui/skelentonLoader";
import { NoTransactions } from "@/components/tabs-ui/noTransactions";
import { useTransactions } from "@/hooks/api/queries/useTransactions";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/hooks/api/keys";
import { ArrowUpRightIcon, ArrowDownIcon, ArrowDownLeftIcon } from "react-native-heroicons/outline";
import TransactionItem from "../components/wallet/TransactionItem";
import Receipt from "../components/wallet/receipt";

const Wallet = () => {
  const { theme } = useTheme();
  const { user } = useUserContext();

  const [active, setActive] = useState<TransactionType | null>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const money = formatMoney(user?.balance ?? 0);
  const [localSelectedTransaction, setLocalSelectedTransaction] =
    useState<ITransaction | null>(null);

  const { transactionId: searchTransactionId } = useLocalSearchParams();

  const queryClient = useQueryClient();

  const {
    data: transactionsData,
    fetchNextPage,
    hasNextPage,
    isLoading: loading,
    isFetchingNextPage,
    isRefetching,
    refetch,
  } = useTransactions(active);

  const onRefresh = useCallback(async () => {
    // Refresh transactions
    await refetch();
    // Invalidate user queries to refresh balance
    queryClient.invalidateQueries({ queryKey: queryKeys.users.me });
    queryClient.invalidateQueries({ queryKey: queryKeys.payments.info });
  }, [refetch, queryClient]);

  const transactions = transactionsData?.pages.flat() ?? [];

  const fullBalance = formatNaira(user?.balance ?? 0);
  const [balanceWhole, balanceDecimal] = fullBalance.includes('.') ? fullBalance.split('.') : [fullBalance, '00'];

  // Calculate Inflow/Outflow stats
  const inflow = transactions.reduce((acc, item) => {
    const action = item.metadata?.action as string | undefined;
    const isSuccess = (item.status || "").toLowerCase() === "success" || (item.status || "").toLowerCase() === "successful";
    const isInflow = 
      item.type === "deposit" || 
      item.type === "escrow_refund" || 
      item.type === "settlement" ||
      (item.type === "transfer" && item.initiator === "system"); // dummy logic for received transfers
    return isSuccess && isInflow ? acc + item.amount : acc;
  }, 0);

  const outflow = transactions.reduce((acc, item) => {
    const action = item.metadata?.action as string | undefined;
    const isSuccess = (item.status || "").toLowerCase() === "success" || (item.status || "").toLowerCase() === "successful";
    const isOutflow = 
      item.type === "withdrawal" || 
      item.type === "escrow_hold" || 
      action === "STARTED_CONTEST" || 
      action === "JOINED_CONTEST" || 
      action === "LOST_CONTEST" ||
      (item.type === "transfer" && item.initiator === "user");
    return isSuccess && isOutflow ? acc + item.amount : acc;
  }, 0);

  const renderItem = ({ item }: { item: ITransaction }) => (
    <TransactionItem 
      item={item} 
      onPress={(t) => {
        setLocalSelectedTransaction(t);
        setShowReceipt(true);
      }} 
    />
  );

  const dark = theme !== false;

  return (
    <PageContainer backgroundColor={theme === false ? "#FAFAFA" : "#141414"}>
      <View style={{ padding: 16 }}>
        <TouchableOpacity 
          onPress={() => Router.back()}
          style={{ marginBottom: 20 }}
        >
          <ChevronLeftIcon size={24} color={theme === false ? "#000" : "#fff"} />
        </TouchableOpacity>

        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Text
            style={{
              fontSize: 12,
              color: theme === false ? "#020B12" : "#8F8F8F",
              fontWeight: "500",
            }}
          >
            Wallet Balance
          </Text>

          <View style={{ overflow: 'hidden', width: 24, height: 24, justifyContent: 'center', alignItems: 'center' }}>
            <CountryPicker 
              withFlag 
              countryCode={"NG"} 
              containerButtonStyle={{ width: 24, height: 24, padding: 0, margin: 0, justifyContent: 'center', alignItems: 'center' }}
            />
          </View>
        </View>
        
        <View style={{ flexDirection: "row", alignItems: "baseline", marginBottom: 24 }}>
          <Text
            style={{
              color: theme === false ? "#020B12" : "#ffffff",
              fontSize: 32,
              fontWeight: "700",
            }}
          >
            {balanceWhole}
          </Text>
          <Text
            style={{
              color: theme === false ? "#020B12" : "#ffffff",
              fontSize: 20,
              fontWeight: "600",
            }}
          >
            .{balanceDecimal}
          </Text>
        </View>

        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
          {/* Withdraw Button */}
          <TouchableOpacity
            onPress={() => Router.push("/(tabs)/components/wallet/withdraw")}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              paddingVertical: 12,
              borderRadius: 40,
              backgroundColor: theme === false ? "#E7F4FD" : "#1A365D",
              gap: 6,
            }}
          >
            <Text style={{ color: "#1D9BF0", fontWeight: "500", fontSize: 12 }}>
              Withdraw
            </Text>
            <ArrowDownLeftIcon size={12} color="#1D9BF0" />
          </TouchableOpacity>

          {/* Transfer Button */}
          <TouchableOpacity
            onPress={() => Router.push("/(tabs)/mainApp/transfer")}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              paddingVertical: 12,
              borderRadius: 100,
              backgroundColor: theme === false ? "#E7F4FD" : "#1A365D",
              gap: 6,
            }}
          >
            <Text style={{ color: "#1D9BF0", fontWeight: "500", fontSize: 12 }}>
              Transfer
            </Text>
            <ArrowUpRightIcon size={12} color="#1D9BF0" />
          </TouchableOpacity>

          {/* Deposit Button */}
          <TouchableOpacity
            onPress={() => Router.push("/(tabs)/components/wallet/deposit")}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              paddingVertical: 12,
              borderRadius: 100,
              backgroundColor: theme === false ? "#E7F4FD" : "#1A365D",
              gap: 6,
            }}
          >
            <Text style={{ color: "#1D9BF0", fontWeight: "500", fontSize: 12 }}>
              Deposit
            </Text>
            <ArrowDownIcon size={12} color="#1D9BF0" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ padding: 16 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <Text style={{ fontSize: 14, fontWeight: "500", color: theme === false ? "#020B12" : "#fff" }}>
            Transactions
          </Text>
          <TouchableOpacity onPress={() => Router.push("/(tabs)/mainApp/all-transactions")}>
             <Text style={{ fontSize: 14, fontWeight: "500", color: theme === false ? "#1D9BF0" : "#fff" }}>See all</Text>
          </TouchableOpacity>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ color: "#8F8F8F", fontSize: 14 }}>In: <Text style={{ color: theme === false ? "#020B12" : "#fff", fontWeight: "500" }}>{formatNaira(inflow)}</Text></Text>
          <Text style={{ color: "#8F8F8F", fontSize: 14 }}>Out: <Text style={{ color: theme === false ? "#020B12" : "#fff", fontWeight: "500" }}>{formatNaira(outflow)}</Text></Text>
        </View>
      </View>

      {/* LOADING / LIST / FALLBACK */}
      {loading && (!transactions || transactions.length === 0) ? (
        <View
          style={{
            borderWidth: 1,
            width: "90%",
            height: "100%",
            margin: "auto",
            borderRadius: 10,
            borderColor: theme === false ? "#E7F4FD" : "#27292B",
            backgroundColor: theme === false ? "#FFFFFF" : "#1D1F20",
            paddingVertical: 13,
            marginBottom: "100%",
          }}
        >
          <YouTubeSkeletonList
            count={7}
            width={"100%"}
            height={100}
            dark={dark}
            contentContainerStyle={{
              marginTop: 10,
              gap: 10,
              marginHorizontal: "auto",
              width: "98%",
            }}
          />
        </View>
      ) : transactions ? (
        <>
          <FlatList
            keyExtractor={(item) => String(item.id)}
            renderItem={renderItem}
            data={transactions.slice(0, 6)}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={isRefetching}
                onRefresh={onRefresh}
                tintColor={theme ? "#fff" : "#1A12BC"}
              />
            }
            onEndReachedThreshold={0.5}
            ListEmptyComponent={
              !loading ? (
                <NoTransactions type={active} />
              ) : null
            }
            contentContainerStyle={{
              borderWidth: 1,
              borderColor: theme === false ? "#E7F4FD" : "#27292B",
              borderRadius: 10,
              paddingVertical: 6,
              width: "90%",
              margin: "auto",
              backgroundColor: theme === false ? "#FFFFFF" : "#1D1F20",
            }}
          />
        </>
      ) : (
        // rare: not loading and transactions is still null (error or first mount)
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: 20,
            marginTop: 100,
          }}
        >
          <Text
            style={{
              fontWeight: "600",
              fontSize: 16,
              marginBottom: 1,
              color: theme ? "#fff" : "#000",
            }}
          >
            Oops!
          </Text>
          <Text
            style={{
              fontSize: 14,
              color: "#8F8F8F",
              textAlign: "center",
              fontWeight: 500,
            }}
          >
            You don’t have any{" "}
            {[null, "contest"].includes(active) ? "transactions" : `${active}s`}
          </Text>
        </View>
      )}

      <Receipt
        showReceipt={showReceipt}
        setShowReceipt={setShowReceipt}
        searchTransactionId={searchTransactionId ? String(searchTransactionId) : null}
        setLocalSelectedTransaction={setLocalSelectedTransaction}
        selectedTransaction={localSelectedTransaction}
      />
    </PageContainer>
  );
};

export default Wallet;
