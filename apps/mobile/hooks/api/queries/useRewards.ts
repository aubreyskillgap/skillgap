import { useAuthenticatedQuery } from "../useAuthenticatedQuery";
import { RewardService } from "@/services/rewards";
import { queryKeys } from "../keys";

export const useRewards = (status?: 'active' | 'claimed') => {
  return useAuthenticatedQuery({
    queryKey: status === 'active' 
      ? queryKeys.rewards.active 
      : status === 'claimed' 
      ? queryKeys.rewards.claimed 
      : queryKeys.rewards.all,
    queryFn: () => (status === 'active' 
      ? RewardService.getActiveRewards() 
      : status === 'claimed' 
      ? RewardService.getClaimedRewards() 
      : RewardService.getAllRewards()),
    staleTime: 1000 * 60 * 2, // 2 minutes
  });
};
