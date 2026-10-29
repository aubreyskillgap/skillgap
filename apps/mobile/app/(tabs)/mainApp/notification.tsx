import PageContainer from "@/components/Containers";
import { useUserContext } from "@/hooks/useAppContext";
import { useTheme } from "@/hooks/useThemeContext";
import { formatDateDisplay } from "@/services/generateRandomHexNumber";
import { Media } from "@/services/media";
import { INotification, NotificationService } from "@/services/notification";
import { Contest } from "@/services/contest";
import { Router } from "@/services/router";
import { chatRoute } from "@/services/chat";
import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { widthPercentageToDP as wp } from "react-native-responsive-screen";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { YouTubeSkeletonList } from "@/components/tabs-ui/skelentonLoader";
import { ToastBox } from "@/services/toast";
import { useNotifications } from "@/hooks/api/queries/useNotifications";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/hooks/api/keys";
import { useJoinContest } from "@/hooks/api/mutations/useJoinContest";
import { useDeclineContest } from "@/hooks/api/mutations/useDeclineContest";
import { useAcceptRefereeInvite } from "@/hooks/api/mutations/useAcceptRefereeInvite";
import { useDeclineRefereeInvite } from "@/hooks/api/mutations/useDeclineRefereeInvite";
import { ContestModalsContainer } from "@/components/tabs-ui/contest/details/contestModalsContainer";
import { SessionUser } from "@/services/user";

const PAGE_SIZE = 20;

const Notification = () => {
  const { theme } = useTheme();
  const dark = theme !== false; 
  const { user } = useUserContext();
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    refetch,
  } = useNotifications(PAGE_SIZE);

  const notifications = useMemo(() => {
    return data?.pages.flatMap((page) => page.data) ?? [];
  }, [data]);

  const [showAcceptModal, setShowAcceptModal] = useState(false);
  const [showDeclineModal, setShowDeclineModal] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState<INotification | null>(null);
  const [showNoMoney, setShowNoMoney] = useState(false);

  const joinContestMutation = useJoinContest();
  const declineContestMutation = useDeclineContest();
  const acceptRefereeInviteMutation = useAcceptRefereeInvite();
  const declineRefereeInviteMutation = useDeclineRefereeInvite();

  useFocusEffect(
    useCallback(() => {
      Router.clearHistory("/(tabs)/mainApp/notification");
    }, [])
  );

  const onRefresh = async () => {
    setIsRefreshing(true);
    await refetch();
    setIsRefreshing(false);
  };

  const handleDecline = async () => {
    if (!selectedNotification || !selectedNotification.contestId) return;
    
    if (selectedNotification.type === "referee_invite") {
      await declineRefereeInviteMutation.mutateAsync(selectedNotification.contestId);
    } else {
      await declineContestMutation.mutateAsync(selectedNotification.contestId);
    }
    
    await markAsRead(selectedNotification.id);
    setShowDeclineModal(false);
    setSelectedNotification(null);
    ToastBox("success", selectedNotification.type === "referee_invite" ? "Invitation declined" : "Challenge declined");
  };

  const handleAccept = async () => {
    if (!selectedNotification || !selectedNotification.contestId) return;

    if (selectedNotification.type === "referee_invite") {
      await acceptRefereeInviteMutation.mutateAsync(selectedNotification.contestId);
    } else {
      if ((selectedNotification.contest?.stake || 0) > (SessionUser?.balance ?? 0)) {
        setShowNoMoney(true);
        setShowAcceptModal(false);
        return;
      }
      await joinContestMutation.mutateAsync(selectedNotification.contestId);
    }
    
    await markAsRead(selectedNotification.id);
    setShowAcceptModal(false);
    setSelectedNotification(null);
    ToastBox("success", selectedNotification.type === "referee_invite" ? "Referee duty accepted!" : "Challenge accepted!");
    Router.push(`/(tabs)/components/contest/myContestDetails?contestId=${selectedNotification.contestId}`);
  };

  const markAsRead = async (id: string) => {
    await NotificationService.markAsRead(id);
    queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
  };

  const getNotificationUserImage = (item: INotification) => {
    // For contest invites/requests, show the host (challenger)
    if (item.type === "contest_invite" || item.type === "contestrequest" || item.type === "referee_invite") {
      return item.contest?.host?.image;
    }

    // For other contest notifications, we typically want to show the "other" person
    // If current user is host, show opponent. If current user is opponent, show host.
    if (item.contest) {
      const isHost = item.contest.hostId === user?.id;
      return isHost ? item.contest.opponent?.image : item.contest.host?.image;
    }

    return null;
  };

  const renderImgComponent = (item: INotification) => {
    switch (item.type) {
      case "transactiondeposit":
        return (
          <Image
            source={
              theme === false
                ? require("../../../assets/icons/depositSuccessLight.png")
                : require("../../../assets/icons/depositSuccessDark.png")
            }
            style={{ height: 30, width: 30 }}
          />
        );
      case "transactionwithdraw":
        return (
          <Image
            source={
              theme === false
                ? require("../../../assets/icons/depositFailedLight.png")
                : require("../../../assets/icons/depositFailedDark.png")
            }
            style={{ width: 30, height: 30 }}
            resizeMode="contain"
          />
        );
      default:
        const userImage = getNotificationUserImage(item);
        const imageUri = userImage 
          ? Media.GetProfileImageUris(userImage).small 
          : Media.GetCategoryImageUris(item.contest?.category?.image).small;

        return (
          <View
            style={{
              alignItems: "center",
              borderWidth: item.contest?.hostId === user?.id ? 0 : 2,
              borderColor: "#EBF2FF",
              borderRadius: 100,
            }}
          >
            <NetworkImage
              loadingUri={require("../../../assets/images/profile-img.png")}
              uri={imageUri}
              style={{ height: 30, width: 30, borderRadius: 20 }}
            />
          </View>
        );
    }
  };

  const renderStyledText = (text?: string) => {
    if (!text) return null;

    const regex = /(₦[\d,]+(?:\.\d+)?|@\w+)/g;
    const parts = text.split(regex);

    return (
      <Text style={{ color: "#9ca3af", fontSize: 12 }}>
        {parts.map((part, index) => {
          if (part.startsWith("@")) {
            return (
              <Text
                key={index}
                style={{ color: "#1D9BF0", fontWeight: "600" }}
              >
                {part}
              </Text>
            );
          }
          if (part.startsWith("₦") || part.startsWith("$")) {
            return (
              <Text
                key={index}
                style={{
                  color: theme === false ? "#000" : "#fff",
                  fontWeight: "600",
                }}
              >
                {part}
              </Text>
            );
          }
          return <Text key={index}>{part}</Text>;
        })}
      </Text>
    );
  };


  const renderItem = ({ item }: { item: INotification }) => {
    const opponentName =
      item.contest?.hostId === user?.id
        ? item.contest?.opponent?.username
        : item.contest?.host?.username;

    const formatAmount = (n?: number) =>
      typeof n === "number"
        ? new Intl.NumberFormat("en-NG", {
            style: "currency",
            currency: "NGN",
          }).format(n)
        : "amount";
    return (
      <TouchableOpacity
        onPress={() => {
          markAsRead(item.id);
          if (item.transactionId) {
            Router.push(`/mainApp/wallet?transactionId=${item.transactionId}`);
          } else if (item.contestId) {
            Router.push(`/(tabs)/components/contest/myContestDetails?contestId=${item.contestId}`);
          } else if (item.type === "chat") {
            // Chat notifications carry neither a contest nor a transaction, so
            // they must route by the message sender. Rows created before the
            // `senderId` column existed fall back to the chats list — the old
            // `/(tabs)/mainApp/home` target does not exist and resolved through
            // +not-found back to the Home tab (the reported splash flash).
            Router.push(
              item.senderId ? chatRoute(item.senderId) : "/(tabs)/mainApp/chats"
            );
          } else {
            Router.push(`/(tabs)/mainApp`);
          }
        }}
      >
        <View
          style={{
            width: "92%",
            marginHorizontal: "auto",
            backgroundColor: theme == false ? "#ffffff" : "#1D1F20",
            borderRadius: 8,
            flexDirection: "column",
            padding: 10,
            gap: 10,
            marginBottom: 10,
            opacity: item.isRead ? 0.7 : 1,
          }}
        >
          <View
            style={{ flexDirection: "row", alignItems: "flex-start", gap: 7 }}
          >
            {renderImgComponent(item)}
            <View>
              <View
                style={{
                  width: wp("75%"),
                  marginBottom: 5,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1, maxWidth: "65%" }}>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: theme === false ? "#000" : "#ffffff",
                      fontSize: 12,
                      fontWeight: "600",
                    }}
                  >
                    {item.header || (item.type === "transactiondeposit"
                      ? "Deposit credited"
                      : item.type === "transactionwithdraw"
                      ? "Withdrawal completed"
                      : item.type === "transactionwithdrawfailed"
                      ? "Withdrawal failed"
                      : item.type === "contestdispute"
                      ? "Contest dispute"
                      : item.type === "contest_invite" || item.type === "contestrequest"
                      ? "Contest Invitation"
                      : item.type === "referee_invite"
                      ? "Referee Request"
                      : item.type === "contest_accepted" || item.type === "conteststarted"
                      ? "Contest Started"
                      : item.type === "contest_declined"
                      ? "Challenge Declined"
                      : item.type === "contest_cancelled"
                      ? "Contest Cancelled"
                      : item.type === "escrow_refund"
                      ? "Refund Processed"
                      : item.type === "contestwon"
                      ? "Congratulations 🎉"
                      : item.type === "contestlost"
                      ? "Ouch "
                      : item.transaction != null
                      ? "Check transaction page for more details"
                      : "Notification!!")}
                  </Text>
                  {!item.isRead && (
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#EF4444', marginLeft: 6 }} />
                  )}
                </View>

                <Text
                  numberOfLines={1}
                  style={{
                    color: "#9ca3af",
                    fontSize: 12,
                    marginLeft: "auto",
                  }}
                >
                  {formatDateDisplay(
                    item.transaction?.timestamp ??
                      item.contest?.createdAt ??
                      item.createdAt ??
                      new Date().toISOString()
                  )}
                </Text>
              </View>

              <View
                style={{ flexDirection: "row", flexWrap: "wrap", width: "70%" }}
              >
                {item.info ? renderStyledText(item.info) : (
                  <Text style={{ color: "#9ca3af", fontSize: 12 }}>
                    {item.type === "transactiondeposit" ? (
                      <>
                        Your deposit of{" "}
                        <Text
                          style={{
                            color: theme === false ? "#000" : "#fff",
                            fontWeight: "600",
                          }}
                        >
                          {formatAmount(item.transaction?.amount)}
                        </Text>{" "}
                        has been credited.
                      </>
                    ) : item.type === "transactionwithdraw" ? (
                      <>
                        Your withdrawal of{" "}
                        <Text
                          style={{
                            color: theme === false ? "#000" : "#fff",
                            fontWeight: "600",
                          }}
                        >
                          {formatAmount(item.transaction?.amount)}
                        </Text>
                        &nbsp; is complete.
                      </>
                    ) : item.type === "transactionwithdrawfailed" ? (
                      <>
                        Your withdrawal of{" "}
                        <Text style={{ color: "#1D9BF0", fontWeight: "600" }}>
                          {formatAmount(item.transaction?.amount)}
                        </Text>
                        &nbsp; failed. Check the transaction receipt for more
                        details.
                      </>
                    ) : item.type === "contestdispute" ? (
                      <>
                        <Text
                          style={{
                            color: "#9ca3af",
                            fontWeight: "600",
                          }}
                        >
                          This contest has been disputed reach out to customer
                          support for more info.
                        </Text>
                      </>
                    ) : item.type === "contest_invite" || item.type === "contestrequest" ? (
                      <>
                        <Text style={{ color: "#1D9BF0", fontWeight: "600" }}>
                          @{item.contest?.host?.username ?? "an opponent"}
                        </Text>
                        &nbsp; challenged you to a contest with a prize of{" "}
                        {formatAmount(item.contest?.stake)}.
                      </>
                    ) : item.type === "referee_invite" ? (
                      <>
                        <Text style={{ color: "#1D9BF0", fontWeight: "600" }}>
                          @{item.contest?.host?.username ?? "an opponent"}
                        </Text>
                        &nbsp; wants you to referee their contest with a prize of{" "}
                        {formatAmount(item.contest?.stake)}.
                      </>
                    ) : item.type === "contest_accepted" || item.type === "conteststarted" ? (
                      <>
                        Your contest with&nbsp;
                        <Text style={{ color: "#1D9BF0", fontWeight: "600" }}>
                          @{opponentName ?? "opponent"}&nbsp;
                        </Text>
                        has started!
                      </>
                    ) : item.type === "contest_declined" ? (
                      <>
                        <Text style={{ color: "#EF4444", fontWeight: "600" }}>
                          @{opponentName ?? "opponent"}
                        </Text>
                        &nbsp; declined your challenge.
                      </>
                    ) : item.type === "contest_cancelled" ? (
                      <>
                        The contest has been cancelled.
                      </>
                    ) : item.type === "escrow_refund" ? (
                      <>
                        Your stake has been refunded to your wallet.
                      </>
                    ) : item.transaction != null ? (
                      <>Check transaction page for more details</>
                    ) : (
                      item.contest?.description ?? "Contest update"
                    )}
                  </Text>
                )}
              </View>
            </View>
          </View>

          {(item.type === "contest_invite" || item.type === "contestrequest" || item.type === "referee_invite") && (
            (item.type === "referee_invite" && item.contest?.refereeId === user?.id && item.contest?.refereeStatus === "pending") ||
            ((item.type === "contest_invite" || item.type === "contestrequest") && item.contest?.participants?.some(p => p.userId === user?.id && p.status === "pending"))
          ) ? (
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-around",
                alignItems: "center",
                marginTop: 10,
              }}
            >
              <TouchableOpacity
                onPress={() => {
                  setSelectedNotification(item);
                  setShowDeclineModal(true);
                }}
                style={{
                  width: "40%",
                  alignItems: "center",
                  paddingHorizontal: 24,
                  paddingVertical: 8,
                  borderRadius: 9999,
                  borderWidth: 2,
                  borderColor: "#EF4444",
                }}
              >
                <Text
                  style={{ color: "#EF4444", fontSize: 14, fontWeight: "500" }}
                >
                  Decline
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setSelectedNotification(item);
                  setShowAcceptModal(true);
                }}
                style={{
                  width: "40%",
                  alignItems: "center",
                  paddingHorizontal: 24,
                  paddingVertical: 8,
                  borderRadius: 9999,
                  backgroundColor: "#22C55E",
                }}
              >
                <Text
                  style={{ color: "#ffffff", fontSize: 14, fontWeight: "500" }}
                >
                  Accept
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <PageContainer backgroundColor={theme == false ? "#FAFAFA" : "#141414"}>
      <ContestModalsContainer
        contest={selectedNotification?.contest ?? null}
        showWarningModal={false}
        setShowWarningModal={() => {}}
        deleteContest={() => {}}
        showDisputeModal={false}
        setShowDisputeModal={() => {}}
        disputeContest={() => {}}
        showAcceptModal={showAcceptModal}
        setShowAcceptModal={setShowAcceptModal}
        joinContest={handleAccept}
        showDeclineModal={showDeclineModal}
        setShowDeclineModal={setShowDeclineModal}
        declineContest={handleDecline}
        joinLoading={joinContestMutation.isPending || declineContestMutation.isPending || acceptRefereeInviteMutation.isPending || declineRefereeInviteMutation.isPending}
        showNoMoney={showNoMoney}
        setShowNoMoney={setShowNoMoney}
        selectWhoWon={false}
        setSelectWhoWon={() => {}}
        selectWinner={() => {}}
        isReferee={selectedNotification?.type === "referee_invite"}
      />
      <View
        style={{
          marginBottom: "6%",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text
          style={{
            fontSize: 16,
            fontWeight: "600",
            color: theme == false ? "#020B12" : "#ffffff",
          }}
        >
          Notifications
        </Text>
      </View>

      {isLoading && notifications.length === 0 ? (
        <YouTubeSkeletonList
          count={7}
          width={"100%"}
          height={100}
          dark={dark}
          contentContainerStyle={{
            marginTop: 10,
            gap: 10,
            marginHorizontal: "auto",
            width: "90%",
          }}
        />
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          ListFooterComponent={
            isFetchingNextPage ? (
              <ActivityIndicator size="small" style={{ marginVertical: 10 }} />
            ) : null
          }
          ListEmptyComponent={
            !isLoading ? (
              <Text
                style={{
                  textAlign: "center",
                  marginTop: 16,
                  color: theme ? "#fff" : "#000",
                  opacity: 0.6,
                }}
              >
                No notifications yet
              </Text>
            ) : null
          }
          contentContainerStyle={{ paddingBottom: 10 }}
          onRefresh={onRefresh}
          refreshing={isRefreshing}
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) {
              fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.5}
        />
      )}
    </PageContainer>
  );
};

export default Notification;
