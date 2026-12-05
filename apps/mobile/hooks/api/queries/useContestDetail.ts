import { useAuthenticatedQuery } from "../useAuthenticatedQuery";
import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";

export const useContestDetail = (contestId: string) => {
  return useAuthenticatedQuery({
    queryKey: queryKeys.contests.detail(contestId),
    queryFn: () => Contest.getContest(contestId),
    enabled: !!contestId,
    staleTime: 1000 * 60, // 1 minute
  });
};
