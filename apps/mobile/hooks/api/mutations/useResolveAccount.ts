import { useMutation } from "@tanstack/react-query";
import { Transaction } from "@/services/transaction";

export const useResolveAccount = () => {
  return useMutation({
    mutationFn: (data: { accountNumber: string; bankCode: string }) =>
      Transaction.resolveAccount(data.accountNumber, data.bankCode),
  });
};
