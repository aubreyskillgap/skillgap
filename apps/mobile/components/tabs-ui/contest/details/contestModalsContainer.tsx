import React from "react";
import WarningModal from "@/components/tabs-ui/modals";
import NotEnoughCash from "@/components/tabs-ui/notEnoughCash";
import WhoWonModal from "@/components/tabs-ui/contest/whowonModal";
import { AcceptContestModal } from "./acceptContestModal";
import { DisputeModal } from "./disputeModal";
import { IContest } from "@/services/contest";
import { SessionUser } from "@/services/user";

interface ContestModalsContainerProps {
  contest: IContest | null;
  showWarningModal: boolean;
  setShowWarningModal: (show: boolean) => void;
  deleteContest: () => void;
  showDisputeModal: boolean;
  setShowDisputeModal: (show: boolean) => void;
  disputeContest: (data: { description: string; evidence: any[] }) => void;
  showAcceptModal: boolean;
  setShowAcceptModal: (show: boolean) => void;
  joinContest: () => void;
  showDeclineModal: boolean;
  setShowDeclineModal: (show: boolean) => void;
  declineContest: () => void;
  joinLoading: boolean;
  showNoMoney: boolean;
  setShowNoMoney: (show: boolean) => void;
  selectWhoWon: boolean;
  setSelectWhoWon: (show: boolean) => void;
  selectWinner: (userId: string) => void;
  selectWinnerLoading?: boolean;
  isReferee?: boolean;
  showStartModal: boolean;
  setShowStartModal: (show: boolean) => void;
  startContest: () => void;
}

export const ContestModalsContainer: React.FC<ContestModalsContainerProps> = ({
  contest,
  showWarningModal,
  setShowWarningModal,
  deleteContest,
  showDisputeModal,
  setShowDisputeModal,
  disputeContest,
  showAcceptModal,
  setShowAcceptModal,
  joinContest,
  showDeclineModal,
  setShowDeclineModal,
  declineContest,
  joinLoading,
  showNoMoney,
  setShowNoMoney,
  selectWhoWon,
  setSelectWhoWon,
  selectWinner,
  selectWinnerLoading,
  isReferee,
  showStartModal,
  setShowStartModal,
  startContest,
}) => {
  return (
    <>
      {showWarningModal && (
        <WarningModal
          proceed={deleteContest}
          cancel={() => setShowWarningModal(false)}
          text={
            contest?.participants?.some(
              (p) => p.userId !== contest.hostId && p.status === "accepted"
            )
              ? "Are you sure you want to cancel this contest? All stakes will be refunded."
              : "Are you sure you want to delete this contest?"
          }
        />
      )}

      {showStartModal && (
        <WarningModal
          proceed={startContest}
          cancel={() => setShowStartModal(false)}
          text="Are you sure you want to start this contest? Once started, no one else will be able to join."
        />
      )}

      <DisputeModal
        isVisible={showDisputeModal}
        contestId={contest?.id || ""}
        contest={contest}
        onClose={() => setShowDisputeModal(false)}
        onSubmit={disputeContest}
        isLoading={joinLoading}
      />

      <AcceptContestModal
        isVisible={showAcceptModal}
        onConfirm={joinContest}
        onCancel={() => setShowAcceptModal(false)}
        stake={contest?.stake || 0}
        loading={joinLoading}
        isReferee={isReferee}
      />

      {showDeclineModal && (
        <WarningModal
          proceed={declineContest}
          cancel={() => setShowDeclineModal(false)}
          loading={joinLoading}
          text={
            contest?.refereeId === SessionUser?.id
              ? "Are you sure you want to decline this referee invitation?"
              : "Are you sure you want to decline this contest invitation?"
          }
        />
      )}

      {showNoMoney && <NotEnoughCash close={() => setShowNoMoney(false)} />}

      {selectWhoWon && (
        <WhoWonModal
          contest={contest}
          close={() => setSelectWhoWon(false)}
          confirmed={selectWinner}
          isLoading={selectWinnerLoading}
        />
      )}
    </>
  );
};
