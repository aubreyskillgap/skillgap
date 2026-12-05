import { useAuthenticatedQuery } from "../useAuthenticatedQuery";
import { queryKeys } from "../keys";
import { Transaction } from "@/services/transaction";

export const useTransactionDetails = (id: string | null) => {
  return useAuthenticatedQuery({
    queryKey: queryKeys.transactions.detail(id || ""),
    queryFn: () => Transaction.getTransactionDetails(id),
    staleTime: 5 * 60 * 1000,
    enabled: !!id,
  });
};
