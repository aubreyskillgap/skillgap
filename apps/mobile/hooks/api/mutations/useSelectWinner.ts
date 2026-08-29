import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";
import { ToastBox } from "@/services/toast";

export const useSelectWinner = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ contestId, winnerId }: { contestId: string; winnerId: string }) => 
      Contest.selectContestWinner(contestId, winnerId),
    onSuccess: (response, { contestId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.detail(contestId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.myContests });
      return response;
    },
    onError: (error: any) => {
      ToastBox("error", error.message || "Failed to select winner");
    },
  });
};
