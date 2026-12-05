import { useQuery } from "@tanstack/react-query";
import { Transaction } from "@/services/transaction";
import { queryKeys } from "../keys";

export const useSavedAccounts = () => {
  return useQuery({
    queryKey: queryKeys.payments.savedAccounts,
    queryFn: () => Transaction.getSavedAccounts(),
    staleTime: 1000 * 60 * 30,
  });
};
