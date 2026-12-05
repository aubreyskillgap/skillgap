import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";
import { ToastBox } from "@/services/toast";

export const useSendDisputeMessage = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ disputeId, message, evidence }: { disputeId: string, message?: string, evidence?: any[] }) => 
      Contest.sendDisputeMessage(disputeId, { message, evidence }),
    onSuccess: (_, { disputeId }) => {
      // Typically we rely on WebSockets for chat updates, but we can invalidate if needed
      // queryClient.invalidateQueries({ queryKey: queryKeys.contests.dispute(...) });
    },
    onError: (error: any) => {
      ToastBox("error", error.message || "Failed to send message");
    },
  });
};
