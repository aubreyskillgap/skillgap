import { useAuthenticatedQuery } from "../useAuthenticatedQuery";
import { Transaction } from "@/services/transaction";
import { queryKeys } from "../keys";

export const useTransactionInfo = () => {
  return useAuthenticatedQuery({
    queryKey: queryKeys.payments.info,
    queryFn: () => Transaction.getTransactionInfo(),
    staleTime: 1000 * 60 * 60, // Cache for 1 hour
  });
};
