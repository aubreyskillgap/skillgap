import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BlocksService } from "@/services/blocks";
import { queryKeys } from "../keys";
import { Toast } from "@/services/toast";

export const useUnblockUser = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) => BlocksService.unblockUser(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.blocks.all });
      Toast.success("User unblocked successfully");
    },
    onError: (error: any) => {
      Toast.error(error.message || "Failed to unblock user");
    },
  });
};
