import { useAuthenticatedQuery } from "../useAuthenticatedQuery";
import { queryKeys } from "../keys";
import { User } from "@/services/user";

export const useSearchUsers = (query: string, limit: number = 5) => {
  const normalizedQuery = query.replace("@", "").trim();
  
  return useAuthenticatedQuery({
    queryKey: queryKeys.users.search(normalizedQuery),
    queryFn: async () => {
      const response = await User.searchUsers(normalizedQuery, limit);
      return response;
    },
    enabled: normalizedQuery.length >= 2,
    staleTime: 1000 * 60, // Cache results for 1 minute
  });
};
