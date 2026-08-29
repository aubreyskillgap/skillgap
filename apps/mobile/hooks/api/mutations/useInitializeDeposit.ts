import { useMutation } from "@tanstack/react-query";
import { Transaction } from "@/services/transaction";
import { queryKeys } from "../keys";

export const useInitializeDeposit = () => {
  return useMutation({
    mutationKey: queryKeys.payments.initialize,
    mutationFn: async ({ email, amount }: { email: string; amount: number }) => {
      const result = await Transaction.initializeDeposit(email, amount);
      if (!result) {
        throw new Error("Failed to initialize deposit");
      }
      return result;
    },
  });
};
