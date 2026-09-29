import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Transaction } from "@/services/transaction";
import { queryKeys } from "../keys";

export const useInitiateWithdrawal = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: {
      amount: number;
      bankCode: string;
      accountNumber: string;
      accountName?: string;
      saveAccount?: boolean;
      bankName?: string;
      reason?: string;
      // WR-05: per-confirmation idempotency key (see services/transaction.ts).
      idempotencyKey?: string;
    }) => Transaction.initiateWithdrawal(data),
    onSuccess: () => {
      // Invalidate user data to refresh balance
      queryClient.invalidateQueries({ queryKey: queryKeys.users.me });
      // Invalidate transaction list to refresh history
      queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all });
    },
  });
};
