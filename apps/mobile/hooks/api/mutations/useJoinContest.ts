import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";
import { ToastBox } from "@/services/toast";

export const useJoinContest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (contestId: string) => Contest.joinContest(contestId),
    onMutate: async (contestId) => {
      await queryClient.cancelQueries({ queryKey: ["contests", "open"] });
      
      const previousOpenContests = queryClient.getQueriesData({ queryKey: ["contests", "open"] });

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

      return { previousOpenContests };
    },
    onSuccess: (_, contestId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.myContests });
      queryClient.invalidateQueries({ queryKey: ["contests", "open"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.detail(contestId) });
      ToastBox("success", "Successfully joined contest");
    },
    onError: (error: any, _, context) => {
      if (context?.previousOpenContests) {
        context.previousOpenContests.forEach(([key, data]) => {
          queryClient.setQueryData(key, data);
        });
      }
      ToastBox("error", error.message || "Failed to join contest");
    },
  });
};
