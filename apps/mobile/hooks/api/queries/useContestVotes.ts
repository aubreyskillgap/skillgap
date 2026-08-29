import { useAuthenticatedQuery } from "../useAuthenticatedQuery";
import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";

export const useContestVotes = (contestId: string) => {
  return useAuthenticatedQuery({
    queryKey: queryKeys.contests.votes(contestId),
    queryFn: () => Contest.getVoteStatus(contestId),
    enabled: !!contestId,
    refetchInterval: 1000 * 10, // Refetch every 10 seconds while voting
  });
};
