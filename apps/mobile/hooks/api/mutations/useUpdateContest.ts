import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Contest, ICreateContestPayload } from "@/services/contest";
import { ToastBox } from "@/services/toast";
import { queryKeys } from "../keys";

export const useUpdateContest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ contestId, payload }: { contestId: string; payload: Partial<ICreateContestPayload> }) => {
      const response = await Contest.updateContest(contestId, payload);
      if (!response) {
        throw new Error("Failed to update contest");
      }
      return response;
    },
    onSuccess: (data) => {
      if (data) {
        queryClient.invalidateQueries({ queryKey: queryKeys.contests.myContests });
        queryClient.invalidateQueries({ queryKey: queryKeys.contests.openContests() });
        queryClient.invalidateQueries({ queryKey: queryKeys.contests.detail(data.id) });
      }
      ToastBox("success", "Contest updated successfully");
    },
    onError: (error: any) => {
      ToastBox("error", error.message || "Failed to update contest");
    },
  });
};
