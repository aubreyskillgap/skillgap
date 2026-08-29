import { useAuthenticatedInfiniteQuery } from "../useAuthenticatedQuery";
import { queryKeys } from "../keys";
import { Transaction, TransactionType } from "@/services/transaction";

export const useTransactions = (type?: TransactionType | null, month?: string, category?: string, startDate?: string, endDate?: string) => {
  return useAuthenticatedInfiniteQuery({
    queryKey: queryKeys.transactions.list(type, month, category, startDate, endDate),
    queryFn: ({ pageParam = 1 }) => Transaction.getTransactions(pageParam as number, type, month, category, startDate, endDate),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      if (!lastPage || lastPage.length === 0) {
        return undefined;
      }
      return allPages.length + 1;
    },
  });
};
