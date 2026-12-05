import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";
import { ToastBox } from "@/services/toast";

export const useDeclineRefereeInvite = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (contestId: string) => Contest.declineRefereeInvite(contestId),
    onSuccess: (_, contestId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.myContests });
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.detail(contestId) });
      ToastBox("success", "Referee invitation declined");
    },
    onError: (error: any) => {
      ToastBox("error", error.message || "Failed to decline referee invitation");
    },
  });
};
