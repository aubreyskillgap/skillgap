import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Contest, ICreateContestPayload } from "@/services/contest";
import { ToastBox } from "@/services/toast";
import { queryKeys } from "../keys";

export const useCreateContest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: ICreateContestPayload) => {
      const response = await Contest.createContest(payload);
      if (!response.success) {
        throw new Error(response.error);
      }
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.myContests });
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.openContests() });
      ToastBox("success", "Contest created successfully");
    },
    onError: (error) => {
      ToastBox("error", error.message || "Failed to create contest");
    },
  });
};
