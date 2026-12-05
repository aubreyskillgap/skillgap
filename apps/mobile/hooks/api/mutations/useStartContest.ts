import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";
import { ToastBox } from "@/services/toast";

export const useStartContest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (contestId: string) => Contest.startContest(contestId),
    onMutate: async (contestId) => {
      // Optimistically remove from open contests if present
      await queryClient.cancelQueries({ queryKey: ["contests", "open"] });
      await queryClient.cancelQueries({ queryKey: queryKeys.contests.detail(contestId) });
      
      const previousOpenContests = queryClient.getQueriesData({ queryKey: ["contests", "open"] });
      const previousDetail = queryClient.getQueryData(queryKeys.contests.detail(contestId));

      queryClient.setQueriesData(
        { queryKey: ["contests", "open"] },
        (oldData: any) => {
          if (!oldData || !oldData.pages) return oldData;
          return {
            ...oldData,
            pages: oldData.pages.map((page: any) => ({
              ...page,
              data: page.data?.filter((c: any) => c.id !== contestId) || [],
            })),
          };
        }
      );

      // Optimistically update details to active status
      queryClient.setQueryData(
        queryKeys.contests.detail(contestId),
        (oldData: any) => {
          if (!oldData) return oldData;
          return {
            ...oldData,
            state: "active",
            isOpen: false,
          };
        }
      );

      return { previousOpenContests, previousDetail };
    },
    onSuccess: (_, contestId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.myContests });
      queryClient.invalidateQueries({ queryKey: ["contests", "open"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.detail(contestId) });
      ToastBox("success", "Contest started");
    },
    onError: (error: any, contestId, context) => {
      if (context?.previousOpenContests) {
        context.previousOpenContests.forEach(([key, data]) => {
          queryClient.setQueryData(key, data);
        });
      }
      if (context?.previousDetail) {
        queryClient.setQueryData(queryKeys.contests.detail(contestId), context.previousDetail);
      }
      ToastBox("error", error.message || "Failed to start contest");
    },
  });
};
