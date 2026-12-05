import { useAuthenticatedQuery } from "../useAuthenticatedQuery";
import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";

export const useDisputeHistory = (contestId: string, enabled: boolean = true) => {
  return useAuthenticatedQuery({
    queryKey: queryKeys.contests.dispute(contestId),
    queryFn: () => Contest.getDisputeHistory(contestId),
    enabled: !!contestId && enabled,
    refetchInterval: 1000 * 30, // Refetch every 30 seconds
  });
};
