import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Transaction } from "@/services/transaction";
import { queryKeys } from "../keys";

export const useVerifyDeposit = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: queryKeys.payments.all,
    mutationFn: async (reference: string) => {
      const result = await Transaction.verifyDeposit(reference);
      return result;
    },
    onSuccess: () => {
      // Refresh user balance after successful deposit
      queryClient.invalidateQueries({ queryKey: queryKeys.users.me });
    },
  });
};