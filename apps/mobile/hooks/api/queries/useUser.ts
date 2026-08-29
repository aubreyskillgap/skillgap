import { useAuthenticatedQuery } from "../useAuthenticatedQuery";
import { User } from "@/services/user";
import { queryKeys } from "../keys";

export const useUser = (id?: string) => {
  return useAuthenticatedQuery({
    queryKey: id ? queryKeys.users.profile(id) : queryKeys.users.me,
    queryFn: () => (id ? User.getUserById(id) : User.Load()),
    staleTime: 1000 * 60 * 5, // Cache for 5 minutes
  });
};
