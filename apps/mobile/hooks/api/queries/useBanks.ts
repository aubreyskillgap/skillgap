import { useAuthenticatedQuery } from "../useAuthenticatedQuery";
import { queryKeys } from "../keys";
import { Transaction } from "@/services/transaction";

export const useBanks = () => {
  return useAuthenticatedQuery({
    queryKey: queryKeys.banks.all,
    queryFn: () => Transaction.getBanks(),
    staleTime: 60 * 60 * 1000
  });
};
