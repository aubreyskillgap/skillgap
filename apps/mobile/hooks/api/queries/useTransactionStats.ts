import { useAuthenticatedQuery } from "../useAuthenticatedQuery";
import { queryKeys } from "../keys";
import { Transaction } from "@/services/transaction";

export const useTransactionStats = (month?: string, startDate?: string, endDate?: string) => {
  return useAuthenticatedQuery({
    queryKey: queryKeys.transactions.stats(month, startDate, endDate),
    queryFn: () => Transaction.getTransactionStats(month, startDate, endDate),
    staleTime: 5 * 60 * 1000,
    enabled: !!(month || startDate || endDate),
  });
};
