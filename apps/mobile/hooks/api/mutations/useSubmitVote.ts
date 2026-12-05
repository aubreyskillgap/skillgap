import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Contest } from "@/services/contest";
import Toast from "react-native-toast-message";
import { queryKeys } from "../keys";

export const useSubmitVote = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      contestId,
      selectedWinnerId,
    }: {
      contestId: string;
      selectedWinnerId: string;
    }) => Contest.submitVote(contestId, selectedWinnerId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.detail(variables.contestId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.votes(variables.contestId) });
      Toast.show({
        type: "success",
        text1: "Vote Submitted",
        text2: "Your vote has been recorded successfully.",
      });
    },
    onError: (error: any) => {
      Toast.show({
        type: "error",
        text1: "Voting Failed",
        text2: error?.message || "Could not submit your vote. Please try again.",
      });
    },
  });
};
