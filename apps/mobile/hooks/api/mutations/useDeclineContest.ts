import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";
import { ToastBox } from "@/services/toast";

export const useDeclineContest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (contestId: string) => Contest.declineContest(contestId),
    onSuccess: (_, contestId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.myContests });
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.detail(contestId) });
      ToastBox("success", "Contest invitation declined");
    },
    onError: (error: any) => {
      ToastBox("error", error.message || "Failed to decline contest");
    },
  });
};
