import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RewardService } from "@/services/rewards";
import { ToastBox } from "@/services/toast";
import { queryKeys } from "../keys";

export const useClaimReward = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userRewardId: string) => RewardService.claimReward(userRewardId),
    onSuccess: (data) => {
      if (data.success) {
        ToastBox("success", `Reward claimed! +${data.pointsAwarded} SK Coins`);
        // Invalidate relevant queries
        queryClient.invalidateQueries({ queryKey: queryKeys.rewards.active });
        queryClient.invalidateQueries({ queryKey: queryKeys.rewards.claimed });
        queryClient.invalidateQueries({ queryKey: queryKeys.rewards.balance });
        // Invalidate user data to update balance globally
        queryClient.invalidateQueries({ queryKey: queryKeys.users.me });
      }
    },
    onError: (error: any) => {
      ToastBox("error", error.message || "Failed to claim reward");
    },
  });
};
