import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Transaction } from "@/services/transaction";
import { queryKeys } from "../keys";

export const useInternalTransfer = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: {
      recipientId: string;
      amount: number;
      note?: string;
    }) => Transaction.initiateInternalTransfer(data),
    onSuccess: () => {
      // Invalidate user data to refresh balance
      queryClient.invalidateQueries({ queryKey: queryKeys.users.me });
      // Invalidate transaction list and stats to refresh history
      queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.transactions.stats() });
    },
  });
};
