import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";
import { ToastBox } from "@/services/toast";

export const useCancelContest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (contestId: string) => Contest.cancelContest(contestId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.myContests });
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.openContests() });
      ToastBox("success", "Contest cancelled successfully");
    },
    onError: (error: any) => {
      ToastBox("error", error.message || "Failed to cancel contest");
    },
  });
};
