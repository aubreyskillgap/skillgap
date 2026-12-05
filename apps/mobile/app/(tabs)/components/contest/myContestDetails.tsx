import PageContainer from "@/components/Containers";
import { useUserContext } from "@/hooks/useAppContext";
import { useTheme } from "@/hooks/useThemeContext";
import { Contest, IContest } from "@/services/contest";
import { Logger } from "@/services/logger";
import { Router } from "@/services/router";
import { SessionUser } from "@/services/user";
import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/hooks/api/keys";
import {
  Animated,
  View,
} from "react-native";
import { heightPercentageToDP as hp } from "react-native-responsive-screen";
import { ContestDetailsSkeleton } from "@/components/tabs-ui/skelentonLoader";
import SuccessfullyJoinedContest from "./successfullyJoinedContest";

// Refactored Components
import { ContestHeader } from "@/components/tabs-ui/contest/details/contestHeader";
import { ContestMatchCard } from "@/components/tabs-ui/contest/details/contestMatchCard";
import { ContestMatchCardTeam } from "@/components/tabs-ui/contest/details/contestMatchCardTeam";
import { ContestMatchCardMulti } from "@/components/tabs-ui/contest/details/contestMatchCardMulti";
import { ContestInfoSections } from "@/components/tabs-ui/contest/details/contestInfoSections";
import { ContestParticipantsList } from "@/components/tabs-ui/contest/details/contestParticipantsList";
import { ContestRefereeSection } from "@/components/tabs-ui/contest/details/contestRefereeSection";
import { ContestActionButtons } from "@/components/tabs-ui/contest/details/contestActionButtons";
import { ContestModalsContainer } from "@/components/tabs-ui/contest/details/contestModalsContainer";
import { VotingStatusBanner } from "@/components/tabs-ui/contest/details/votingStatusBanner";
import { FloatingChatButton } from "@/components/tabs-ui/contest/details/floatingChatButton";
import { ContestChatModal } from "@/components/tabs-ui/contest/details/contestChatModal";

// Hooks
import { useContestDetail } from "@/hooks/api/queries/useContestDetail";
import { useJoinContest } from "@/hooks/api/mutations/useJoinContest";
import { useStartContest } from "@/hooks/api/mutations/useStartContest";
import { useDeclineContest } from "@/hooks/api/mutations/useDeclineContest";
import { useCancelContest } from "@/hooks/api/mutations/useCancelContest";
import { useDisputeContest } from "@/hooks/api/mutations/useDisputeContest";
import { useSelectWinner } from "@/hooks/api/mutations/useSelectWinner";
import { useAcceptRefereeInvite } from "@/hooks/api/mutations/useAcceptRefereeInvite";
import { useDeclineRefereeInvite } from "@/hooks/api/mutations/useDeclineRefereeInvite";
import { useSubmitVote } from "@/hooks/api/mutations/useSubmitVote";
import { useContestVotes } from "@/hooks/api/queries/useContestVotes";
import { useVoting } from "@/hooks/useVoting";
import { formatNumber } from "@/services/formValidation";
import { formatNaira } from "@/utitlity/currency";
import { useContestChat } from "@/hooks/api/queries/useContestChat";

type ContestStage = "View" | "OwnerEdit" | "Ongoing" | "Join" | "RefereeInvite";

const MyContestDetails = () => {
  const { user, transactionInfo } = useUserContext();
  const { theme } = useTheme();

  const scrollY = useRef(new Animated.Value(0)).current;
  const HEADER_MAX_HEIGHT = hp("30%");
  const HEADER_MIN_HEIGHT = hp("10%");
  const SCROLL_DISTANCE = HEADER_MAX_HEIGHT - HEADER_MIN_HEIGHT;

  const headerHeight = scrollY.interpolate({
    inputRange: [0, SCROLL_DISTANCE],
    outputRange: [HEADER_MAX_HEIGHT, HEADER_MIN_HEIGHT],
    extrapolate: "clamp",
  });

  const imageOpacity = scrollY.interpolate({
    inputRange: [0, SCROLL_DISTANCE / 2, SCROLL_DISTANCE],
    outputRange: [1, 0.9, 0.8],
    extrapolate: "clamp",
  });

  const stickyOpacity = scrollY.interpolate({
    inputRange: [SCROLL_DISTANCE - 40, SCROLL_DISTANCE],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });

  const [showWarningModal, setShowWarningModal] = useState(false);
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [selectWhoWon, setSelectWhoWon] = useState(false);
  const [showNoMoney, setShowNoMoney] = useState(false);
  const [showJoinedMessage, setShowJoinedMessage] = useState(false);
  const [showStartModal, setShowStartModal] = useState(false);
  const [showAcceptModal, setShowAcceptModal] = useState(false);
  const [showDeclineModal, setShowDeclineModal] = useState(false);

  const { contestId } = useLocalSearchParams();
  
  // React Query Hooks
  const { data: contest, isLoading: loadingContest } = useContestDetail(contestId as string);
  const joinContestMutation = useJoinContest();
  const startContestMutation = useStartContest();
  const declineContestMutation = useDeclineContest();
  const cancelContestMutation = useCancelContest();
  const disputeContestMutation = useDisputeContest();
  const selectWinnerMutation = useSelectWinner();
  const acceptRefereeInviteMutation = useAcceptRefereeInvite();
  const declineRefereeInviteMutation = useDeclineRefereeInvite();
  const submitVoteMutation = useSubmitVote();
  const voteStatus = useVoting(contestId as string);
  const queryClient = useQueryClient();

  const [showChatModal, setShowChatModal] = useState(false);
  const chat = useContestChat(contestId as string, showChatModal, showChatModal);
  const { unreadCount } = chat;

  const [contestStage, setContestStage] = useState<ContestStage>("Join");
  const prevStateRef = useRef<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      setShowNoMoney(false);
      setSelectWhoWon(false);
      setShowDisputeModal(false);
      setShowWarningModal(false);
      setShowJoinedMessage(false);
      setShowStartModal(false);
      setShowAcceptModal(false);
      setShowDeclineModal(false);
      setShowChatModal(false);
    }, [])
  );

  useEffect(() => {
    if (contest) {
      setStage(contest);
      
      // Check for settlement transition (e.g. from disputed to completed via admin)
      if (
        contest.state === "completed" && 
        prevStateRef.current && 
        prevStateRef.current !== "completed" &&
        prevStateRef.current !== "View" // Initial state before load
      ) {
        handleSettlementResponse(contest);
      }
      
      prevStateRef.current = contest.state;
    }
  }, [contest]);

  const handleSettlementRefresh = async () => {
    // Invalidate and refetch
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.detail(contestId as string) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.votes(contestId as string) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.myContests }),
    ]);
  };

  // Handle Voting Settlement Refresh
  useEffect(() => {
    if (!voteStatus || !voteStatus.deadline || voteStatus.state !== "voting") return;

    const deadlineTime = new Date(voteStatus.deadline).getTime();
    const now = new Date().getTime();
    const delay = deadlineTime - now;

    if (delay <= 0) {
      handleSettlementRefresh();
      return;
    }

    const timer = setTimeout(() => {
      handleSettlementRefresh();
    }, delay + 2000);

    return () => clearTimeout(timer);
  }, [voteStatus?.deadline, voteStatus?.state]);

  const setStage = (contest: IContest) => {
    let stage: ContestStage = "View";
    const userId = user?.id;
    const isParticipant = contest.participants?.some((p) => p.userId === userId);

    const userStatus = contest.participants?.find((p) => p.userId === userId)?.status;

    // Check if user is the referee
    const isReferee = contest.refereeId === userId;
    const refereeStatus = contest.refereeStatus;

    switch (contest.state) {
      case "pending":
      case "active":
      case "voting":
        if (contest.hostId === userId) {
          stage = contest.state === "pending" ? "OwnerEdit" : "Ongoing";
        } else if (isReferee && refereeStatus === "pending") {
          stage = "RefereeInvite";
        } else if (userStatus === "pending" || (userStatus === undefined && contest.isOpen)) {
          stage = "Join";
        } else if (userStatus === "accepted" || (isReferee && refereeStatus === "accepted")) {
          stage = contest.state === "pending" ? "Join" : "Ongoing";
        }
        break;
      case "disputed":
        stage = "Ongoing"; // Keep ongoing UI for disputed contests
        break;
    }

    setContestStage(stage);
  };

  const isReferee = contest?.refereeId === user?.id;

  const declineContest = async () => {
    if (declineContestMutation.isPending || declineRefereeInviteMutation.isPending || !contest) return;
    
    if (contestStage === "RefereeInvite") {
      await declineRefereeInviteMutation.mutateAsync(contestId as string);
    } else {
      await declineContestMutation.mutateAsync(contestId as string);
    }
    
    setShowDeclineModal(false);
    Router.back();
  };

  const acceptRefereeInvite = async () => {
    if (acceptRefereeInviteMutation.isPending || !contest) return;
    await acceptRefereeInviteMutation.mutateAsync(contestId as string);
    setShowAcceptModal(false);
  };

  const navigateBack = () => {
    Router.back();
  };

  const deleteContest = async () => {
    if (contestId && !cancelContestMutation.isPending) {
      await cancelContestMutation.mutateAsync(contestId as string);
      setShowWarningModal(false);
      Router.back();
    }
  };

  const joinContest = async () => {
    if (joinContestMutation.isPending || !contest) return;

    if (contest.stake > (SessionUser?.balance ?? 0)) {
      setShowNoMoney(true);
      return;
    }

    const response = await joinContestMutation.mutateAsync(contestId as string);
    if (response) {
      setShowJoinedMessage(true);
    }
    setShowAcceptModal(false);
  };

  const startContest = async () => {
    if (startContestMutation.isPending || !contestId) return;
    await startContestMutation.mutateAsync(contestId as string);
    setShowStartModal(false);
  };

  const disputeContest = async (data: { description: string; evidence: any[] }) => {
    if (contest && !disputeContestMutation.isPending) {
      await disputeContestMutation.mutateAsync({
        contestId: contestId as string,
        description: data.description,
        evidence: data.evidence,
      });
    }
  };

  const selectWinner = async (winnerId: string) => {
    if (!contest || selectWinnerMutation.isPending) return;

    const response = await selectWinnerMutation.mutateAsync({ contestId: contest.id, winnerId });
    if (response) {
      handleSettlementResponse(response);
    }
  };

  const handleVote = async (selectedWinnerId: string) => {
    if (!contest || submitVoteMutation.isPending) return;

    const response = await submitVoteMutation.mutateAsync({ contestId: contest.id, selectedWinnerId });
    if (response) {
      // If the vote caused immediate settlement
      if (response.action === "settled" && response.data) {
        handleSettlementResponse(response.data);
      } else if (response.action === "dispute_created") {
        Router.push("/components/contest/waitingForResults");
      } else {
        setSelectWhoWon(false);
      }
    }
  };

  const handleSettlementResponse = (response: any) => {
    const actualWinnerId = response.winnerId;
    if (!actualWinnerId) {
      Router.push("/components/contest/waitingForResults");
      return;
    }

    const participantCount = response.participants?.length || 2;
    const escrowTotal = response.escrowTotal || (contest!.stake * participantCount);
    const skillGapFee = (escrowTotal * (transactionInfo?.feePercentage ?? 3.0)) / 100;
    const refereeComm = contest!.refereeId ? (escrowTotal * (transactionInfo?.refereePercentage ?? 2.0)) / 100 : 0;
    const finalPayout = escrowTotal - skillGapFee - refereeComm;

    const isReferee = contest!.refereeId === user?.id;

    if (isReferee) {
      Router.back();
      return;
    }

    const winner = response.participants?.find((p: any) => p.userId === actualWinnerId)?.user || response.host;
    const winnerName = winner?.username || "You";
    
    const opponent = response.participants?.find((p: any) => p.userId !== actualWinnerId)?.user || contest!.opponent;
    const opponentName = opponent?.username || "Opponent";

    const route =
      actualWinnerId === user?.id
        ? `/components/contest/winnerCard?tagName=${winnerName}&opponentTagName=${opponentName}&stake=${formatNaira(finalPayout)}`
        : `/components/contest/lostCard?opponentTagName=${winnerName}&stake=${formatNaira(contest!.stake)}`;
    
    Router.push(route);
  };

  const getContestReward = () => {
    if (!contest) return 0;
    // Referee receives percentage of escrow
    if (isReferee && (contest as any).refereeStatus === "accepted") {
      const participantCount = contest.participants?.length || 2;
      const escrowTotal = contest.stake * participantCount;
      return (escrowTotal * (transactionInfo?.refereePercentage ?? 2.0)) / 100;
    }

    const fee = transactionInfo?.feePercentage ?? 3.0;
    const refereeFee = contest.refereeId ? (transactionInfo?.refereePercentage ?? 2.0) : 0;
    const rewardChunk = (100 - fee - refereeFee) / 100;
    const participantCount = contest.participants?.length || 2;
    return rewardChunk * (contest.stake * participantCount);
  };

  const formatContestDate = (dateString: string) => {
    const date = new Date(dateString);
    const day = date.getDate();
    const month = date.toLocaleString("default", { month: "short" });
    const year = date.getFullYear();
    const time = date
      .toLocaleString("default", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
    return `${day} ${month} ${year}, ${time}`;
  };

  if (showJoinedMessage && contest) {
    return (
      <SuccessfullyJoinedContest
        contest={contest}
        onRoute={() => Router.push("/(tabs)/mainApp/")}
      />
    );
  }

  return (
    <PageContainer 
      backgroundColor={theme === false ? "#FAFAFA" : "#0A0A0A"}
      style={{ paddingTop: 0 }}
    >
      <>
        {loadingContest || !contest ? (
          <ContestDetailsSkeleton dark={theme !== false} />
        ) : (
          <>
            <ContestHeader
              contest={contest ?? null}
              theme={theme}
              headerHeight={headerHeight}
              imageOpacity={imageOpacity}
              stickyOpacity={stickyOpacity}
              HEADER_MIN_HEIGHT={HEADER_MIN_HEIGHT}
              navigateBack={navigateBack}
            />

            <Animated.ScrollView
              style={{ zIndex: 5 }} // Scroll over banner (1), under sticky (30)
              keyboardShouldPersistTaps="handled"
              onScroll={Animated.event(
                [{ nativeEvent: { contentOffset: { y: scrollY } } }],
                { useNativeDriver: false }
              )}
              scrollEventThrottle={16}
            >
              <View style={{ marginTop: HEADER_MAX_HEIGHT }} />

              {contest?.isTeamBased ? (
                <ContestMatchCardTeam
                  contest={contest}
                  theme={theme}
                  user={user}
                />
              ) : contest?.isGroup ? (
                <ContestMatchCardMulti
                  contest={contest}
                  theme={theme}
                  user={user}
                />
              ) : (
                <ContestMatchCard
                  contest={contest ?? null}
                  theme={theme}
                  user={user}
                />
              )}

              {voteStatus && (
                <VotingStatusBanner
                  state={voteStatus.state || ""}
                  votes={voteStatus.votes || []}
                  deadline={voteStatus.deadline || null}
                  theme={theme}
                  contest={contest}
                />
              )}

              <ContestInfoSections
                contest={contest ?? null}
                theme={theme}
                formatContestDate={formatContestDate}
                getContestReward={getContestReward}
                feePercentage={transactionInfo?.feePercentage ?? 3.0}
                refereePercentage={transactionInfo?.refereePercentage ?? 2.0}
              />

              <ContestParticipantsList
                contest={contest ?? null}
                theme={theme}
              />

              <ContestRefereeSection
                contest={contest ?? null}
                theme={theme}
              />

              <ContestActionButtons
                contest={contest ?? null}
                contestStage={contestStage}
                theme={theme}
                joinLoading={joinContestMutation.isPending || acceptRefereeInviteMutation.isPending}
                setShowWarningModal={setShowWarningModal}
                setShowDisputeModal={setShowDisputeModal}
                setSelectWhoWon={setSelectWhoWon}
                setShowAcceptModal={setShowAcceptModal}
                setShowDeclineModal={setShowDeclineModal}
                userId={user?.id}
                hasVoted={voteStatus?.votes?.some((v: any) => v.voterId === user?.id)}
                isVoting={voteStatus?.state === "voting"}
                startLoading={startContestMutation.isPending}
                setShowStartModal={setShowStartModal}
              />
            </Animated.ScrollView>
          </>
        )}

        <ContestModalsContainer
          contest={contest ?? null}
          showWarningModal={showWarningModal}
          setShowWarningModal={setShowWarningModal}
          deleteContest={deleteContest}
          showDisputeModal={showDisputeModal}
          setShowDisputeModal={setShowDisputeModal}
          disputeContest={disputeContest}
          showAcceptModal={showAcceptModal}
          setShowAcceptModal={setShowAcceptModal}
          joinContest={contestStage === "RefereeInvite" ? acceptRefereeInvite : joinContest}
          showDeclineModal={showDeclineModal}
          setShowDeclineModal={setShowDeclineModal}
          declineContest={declineContest}
          joinLoading={joinContestMutation.isPending || declineContestMutation.isPending || acceptRefereeInviteMutation.isPending || declineRefereeInviteMutation.isPending || disputeContestMutation.isPending}
          showNoMoney={showNoMoney}
          setShowNoMoney={setShowNoMoney}
          selectWhoWon={selectWhoWon}
          setSelectWhoWon={setSelectWhoWon}
          selectWinner={contestStage === "Ongoing" && !isReferee ? handleVote : selectWinner}
          selectWinnerLoading={selectWinnerMutation.isPending || submitVoteMutation.isPending}
          isReferee={contestStage === "RefereeInvite" || isReferee}
          showStartModal={showStartModal}
          setShowStartModal={setShowStartModal}
          startContest={startContest}
        />

        <FloatingChatButton onPress={() => setShowChatModal(true)} count={unreadCount} />
        
        <ContestChatModal 
          isVisible={showChatModal}
          contest={contest || null}
          onClose={() => setShowChatModal(false)}
          chat={chat}
        />
      </>
    </PageContainer>
  );
};

export default MyContestDetails;
