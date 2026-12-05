import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";
import { useAuthenticatedQuery } from "../useAuthenticatedQuery";

export const useHighestStakeContests = (categoryId?: string | null) => {
  return useAuthenticatedQuery({
    queryKey: queryKeys.contests.highestStakes(categoryId),
    queryFn: () => Contest.getHighestStakeContests(categoryId),
    staleTime: 5 * 60 * 1000,
  });
};
