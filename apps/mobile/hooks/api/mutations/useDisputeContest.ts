import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";
import { ToastBox } from "@/services/toast";

export const useDisputeContest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ contestId, description, evidence }: { contestId: string, description: string, evidence: any[] }) => 
      Contest.disputeContest(contestId, { description, evidence }),
    onSuccess: (_, { contestId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.detail(contestId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.dispute(contestId) });
      ToastBox("success", "Dispute updated");
    },
    onError: (error: any) => {
      ToastBox("error", error.message || "Failed to dispute contest");
    },
  });
};
