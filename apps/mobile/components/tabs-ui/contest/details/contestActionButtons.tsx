import React from "react";
import { View, TouchableOpacity, Text, ActivityIndicator } from "react-native";
import { heightPercentageToDP as hp } from "react-native-responsive-screen";
import { Router } from "@/services/router";
import { SessionUser } from "@/services/user";
import { IContest } from "@/services/contest";

interface ContestActionButtonsProps {
  contest: IContest;
  contestStage: string;
  theme: boolean | null;
  joinLoading: boolean;
  setShowWarningModal: (show: boolean) => void;
  setShowDisputeModal: (show: boolean) => void;
  setSelectWhoWon: (show: boolean) => void;
  setShowAcceptModal: (show: boolean) => void;
  setShowDeclineModal: (show: boolean) => void;
  userId?: string;
  hasVoted?: boolean;
  isVoting?: boolean;
  startLoading?: boolean;
  setShowStartModal?: (show: boolean) => void;
}

export const ContestActionButtons: React.FC<ContestActionButtonsProps> = ({
  contest,
  contestStage,
  theme,
  joinLoading,
  setShowWarningModal,
  setShowDisputeModal,
  setSelectWhoWon,
  setShowAcceptModal,
  setShowDeclineModal,
  userId,
  hasVoted,
  isVoting,
  startLoading,
  setShowStartModal,
}) => {
  switch (contestStage) {
    case "View":
      return null;

    case "OwnerEdit":
      const anyoneAccepted = contest?.participants?.some(
        (p) => p.userId !== contest.hostId && p.status === "accepted"
      );

      const showEdit = !anyoneAccepted;
      const showStart = contest?.isGroup;
      
      let buttonCount = 1; // For Delete/Cancel
      if (showEdit) buttonCount++;
      if (showStart) buttonCount++;

      const buttonWidth = buttonCount === 3 ? "31%" : buttonCount === 2 ? "48%" : "100%";

      return (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            width: "100%",
            paddingHorizontal: 20,
          }}
        >
          <TouchableOpacity
            disabled={joinLoading}
            style={{
              width: buttonWidth,
              height: hp("6%"),
              borderRadius: 100,
              padding: 10,
              backgroundColor: "transparent",
              borderWidth: 1,
              borderColor: "#1D9BF0",
              flexDirection: "row",
              justifyContent: "center",
              alignItems: "center",
              marginBottom: 40,
            }}
            onPress={() => setShowWarningModal(true)}
          >
            {joinLoading ? (
              <ActivityIndicator size="small" color="#1D9BF0" />
            ) : (
              <Text
                style={{
                  color: theme === false ? "#1D9BF0" : "#ffffff",
                  fontSize: 14,
                }}
              >
                {anyoneAccepted ? "Cancel" : "Delete"}
              </Text>
            )}
          </TouchableOpacity>

          {showEdit && (
            <TouchableOpacity
              disabled={joinLoading}
              style={{
                width: buttonWidth,
                height: hp("6%"),
                borderRadius: 100,
                padding: 10,
                backgroundColor: joinLoading ? "#9CA3AF" : "#1D9BF0",
                flexDirection: "row",
                justifyContent: "center",
                alignItems: "center",
                marginBottom: 40,
              }}
              onPress={() => {
                Router.push({
                  pathname: "/(tabs)/components/contest/createContest",
                  params: { contestId: contest?.id, edit: "true" },
                });
              }}
            >
              {joinLoading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={{ color: "#ffffff", fontSize: 14 }}>Edit</Text>
              )}
            </TouchableOpacity>
          )}

          {showStart && (
            <TouchableOpacity
              disabled={startLoading || (contest?.participants?.length || 0) < 2}
              style={{
                width: buttonWidth,
                height: hp("6%"),
                borderRadius: 100,
                padding: 10,
                backgroundColor: (startLoading || (contest?.participants?.length || 0) < 2) ? "#9CA3AF" : "#22C55E",
                flexDirection: "row",
                justifyContent: "center",
                alignItems: "center",
                marginBottom: 40,
              }}
              onPress={() => setShowStartModal && setShowStartModal(true)}
            >
              {startLoading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={{ color: "#ffffff", fontSize: 14 }}>Start</Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      );

    case "Ongoing":
      const hasAcceptedReferee = contest.refereeId && contest.refereeStatus === "accepted";
      const isReferee = userId === contest.refereeId;
      const isHost = userId === contest.hostId;
      
      const isParticipant = contest.participants?.some((p) => p.userId === userId && p.status === "accepted");
      const isCaptain = contest.isTeamBased && contest.teams?.some(t => t.captainId === userId) && isParticipant;

      // Visibility Rules:
      // 1. Referee ALWAYS sees "Who won?"
      // 2. In Team Battle: Only Captains see "Who won?" and "Dispute"
      // 3. In Group/1v1: Everyone sees "Who won?"
      const canReportResult = isReferee || (contest.isTeamBased ? isCaptain : isParticipant);
      const canDispute = contest.isTeamBased ? isCaptain : isParticipant;

      if (hasAcceptedReferee) {
        if (isReferee) {
          return (
            <View style={{ width: "100%", paddingHorizontal: 20 }}>
              <TouchableOpacity
                disabled={joinLoading || hasVoted}
                onPress={() => setSelectWhoWon(true)}
                style={{
                  width: "100%",
                  height: hp("6%"),
                  borderRadius: 100,
                  padding: 10,
                  backgroundColor: (joinLoading || hasVoted) ? "#9CA3AF" : "#1D9BF0",
                  flexDirection: "row",
                  justifyContent: "center",
                  alignItems: "center",
                  marginBottom: 40,
                }}
              >
                {joinLoading ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={{ color: "#ffffff", fontSize: 16 }}>
                    {hasVoted ? "Voted" : "Who won?"}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          );
        }

        if (canDispute && !isVoting) {
          return (
            <View style={{ width: "100%", paddingHorizontal: 20 }}>
              <TouchableOpacity
                disabled={joinLoading}
                onPress={() => setShowDisputeModal(true)}
                style={{
                  width: "100%",
                  height: hp("6%"),
                  borderRadius: 100,
                  padding: 10,
                  backgroundColor: "transparent",
                  flexDirection: "row",
                  justifyContent: "center",
                  alignItems: "center",
                  marginBottom: 40,
                  borderWidth: 1,
                  borderColor: joinLoading ? "#9CA3AF" : "#1D9BF0",
                }}
              >
                {joinLoading ? (
                  <ActivityIndicator size="small" color="#1D9BF0" />
                ) : (
                  <Text
                    style={{
                      color: theme === false ? "#000" : "#ffffff",
                      fontSize: 16,
                    }}
                  >
                    {contest.state === "disputed" ? "View Dispute" : "Dispute"}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          );
        }
        return null;
      }

      const reportVisible = canReportResult && (contest.state !== "disputed" || isReferee);

      return (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-evenly",
            width: "100%",
            paddingHorizontal: 20,
          }}
        >
          {canDispute && !isVoting && (
            <TouchableOpacity
              disabled={joinLoading}
              onPress={() => setShowDisputeModal(true)}
              style={{
                width: reportVisible ? "45%" : "100%",
                height: hp("6%"),
                borderRadius: 100,
                padding: 10,
                backgroundColor: "transparent",
                flexDirection: "row",
                justifyContent: "center",
                alignItems: "center",
                marginBottom: 40,
                borderWidth: 1,
                borderColor: joinLoading ? "#9CA3AF" : "#1D9BF0",
              }}
            >
              {joinLoading ? (
                <ActivityIndicator size="small" color="#1D9BF0" />
              ) : (
                <Text
                  style={{
                    color: theme === false ? "#000" : "#ffffff",
                    fontSize: 16,
                  }}
                >
                  {contest.state === "disputed" ? "View Dispute" : "Dispute"}
                </Text>
              )}
            </TouchableOpacity>
          )}

          {reportVisible && (
            <TouchableOpacity
              disabled={joinLoading || hasVoted}
              onPress={() => setSelectWhoWon(true)}
              style={{
                width: (canDispute && !isVoting) ? "45%" : "100%",
                height: hp("6%"),
                borderRadius: 100,
                padding: 10,
                backgroundColor: (joinLoading || hasVoted) ? "#9CA3AF" : "#1D9BF0",
                flexDirection: "row",
                justifyContent: "center",
                alignItems: "center",
                marginBottom: 40,
              }}
            >
              {joinLoading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={{ color: "#ffffff", fontSize: 16 }}>
                  {hasVoted ? "Voted" : "Who won?"}
                </Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      );

    case "Join":
      const userParticipant = contest?.participants?.find(
        (p) => p.userId === userId
      );
      const isActuallyInvited = userParticipant?.status === "pending";
      const hasJoined = userParticipant?.status === "accepted";

      return (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-evenly",
            width: "100%",
            paddingHorizontal: 20,
          }}
        >
          {isActuallyInvited ? (
            <>
              <TouchableOpacity
                disabled={joinLoading}
                onPress={() => setShowDeclineModal(true)}
                style={{
                  width: "45%",
                  height: hp("6%"),
                  borderRadius: 100,
                  padding: 10,
                  backgroundColor: "transparent",
                  borderWidth: 1,
                  borderColor: "#6B7280",
                  flexDirection: "row",
                  justifyContent: "center",
                  alignItems: "center",
                  marginBottom: 40,
                }}
              >
                {joinLoading ? (
                  <ActivityIndicator size="small" color="#6B7280" />
                ) : (
                  <Text
                    style={{
                      color: theme === false ? "#6B7280" : "#ffffff",
                      fontSize: 16,
                    }}
                  >
                    Decline
                  </Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                disabled={joinLoading}
                onPress={() => setShowAcceptModal(true)}
                style={{
                  width: "45%",
                  height: hp("6%"),
                  borderRadius: 100,
                  padding: 10,
                  backgroundColor: joinLoading ? "#9CA3AF" : "#22C55E",
                  flexDirection: "row",
                  justifyContent: "center",
                  alignItems: "center",
                  marginBottom: 40,
                }}
              >
                {joinLoading ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={{ color: "#ffffff", fontSize: 16 }}>Accept</Text>
                )}
              </TouchableOpacity>
            </>
          ) : hasJoined ? (
            <TouchableOpacity
              disabled
              style={{
                width: "90%",
                height: hp("6%"),
                borderRadius: 100,
                padding: 10,
                backgroundColor: "#9CA3AF",
                flexDirection: "row",
                justifyContent: "center",
                alignItems: "center",
                marginBottom: 40,
              }}
            >
              <Text style={{ color: "#ffffff", fontSize: 16 }}>Joined</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              disabled={joinLoading}
              onPress={() => setShowAcceptModal(true)}
              style={{
                width: "90%",
                height: hp("6%"),
                borderRadius: 100,
                padding: 10,
                backgroundColor: joinLoading ? "#9CA3AF" : "#1D9BF0",
                flexDirection: "row",
                justifyContent: "center",
                alignItems: "center",
                marginBottom: 40,
              }}
            >
              {joinLoading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={{ color: "#ffffff", fontSize: 16 }}>Join</Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      );

    case "RefereeInvite":
      return (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-evenly",
            width: "100%",
            paddingHorizontal: 20,
          }}
        >
          <TouchableOpacity
            disabled={joinLoading}
            onPress={() => setShowDeclineModal(true)}
            style={{
              width: "45%",
              height: hp("6%"),
              borderRadius: 100,
              padding: 10,
              backgroundColor: "transparent",
              borderWidth: 1,
              borderColor: "#6B7280",
              flexDirection: "row",
              justifyContent: "center",
              alignItems: "center",
              marginBottom: 40,
            }}
          >
            {joinLoading ? (
              <ActivityIndicator size="small" color="#6B7280" />
            ) : (
              <Text
                style={{
                  color: theme === false ? "#6B7280" : "#ffffff",
                  fontSize: 16,
                }}
              >
                Decline
              </Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            disabled={joinLoading}
            onPress={() => setShowAcceptModal(true)}
            style={{
              width: "45%",
              height: hp("6%"),
              borderRadius: 100,
              padding: 10,
              backgroundColor: joinLoading ? "#9CA3AF" : "#22C55E",
              flexDirection: "row",
              justifyContent: "center",
              alignItems: "center",
              marginBottom: 40,
            }}
          >
            {joinLoading ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={{ color: "#ffffff", fontSize: 16 }}>Accept</Text>
            )}
          </TouchableOpacity>
        </View>
      );

    default:
      return null;
  }
};
