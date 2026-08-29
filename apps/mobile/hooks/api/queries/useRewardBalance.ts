import { useAuthenticatedQuery } from "../useAuthenticatedQuery";
import { RewardService } from "@/services/rewards";
import { queryKeys } from "../keys";

export const useRewardBalance = () => {
  return useAuthenticatedQuery({
    queryKey: queryKeys.rewards.balance,
    queryFn: () => RewardService.getBalance(),
    staleTime: 1000 * 30, // 30 seconds
  });
};
