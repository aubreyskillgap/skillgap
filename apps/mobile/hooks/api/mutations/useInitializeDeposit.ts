import { useMutation } from "@tanstack/react-query";
import { Transaction } from "@/services/transaction";
import { queryKeys } from "../keys";

export const useInitializeDeposit = () => {
  return useMutation({
    mutationKey: queryKeys.payments.initialize,
    mutationFn: ({ email, amount }: { email: string; amount: number }) =>
      Transaction.initializeDeposit(email, amount),
  });
};
