import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";
import { ToastBox } from "@/services/toast";

export const useAcceptRefereeInvite = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (contestId: string) => Contest.acceptRefereeInvite(contestId),
    onSuccess: (_, contestId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.myContests });
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.detail(contestId) });
      ToastBox("success", "Successfully accepted referee invitation");
    },
    onError: (error: any) => {
      ToastBox("error", error.message || "Failed to accept referee invitation");
    },
  });
};
