import { useAuthenticatedQuery } from "../useAuthenticatedQuery";
import { User } from "@/services/user";
import { queryKeys } from "../keys";
import { useIsFocused } from "@react-navigation/native";
import { PaginationDto } from "@/common/dto/pagination.dto";

export const useLeaderboard = (pagination: PaginationDto = { page: 1, perPage: 20 }) => {
  const isFocused = useIsFocused();

  return useAuthenticatedQuery({
    queryKey: [...queryKeys.users.leaderboard, pagination],
    queryFn: () => User.getLeaderboard(pagination),
    staleTime: 1000 * 60 * 10, // Cache for 10 minutes
    enabled: isFocused,
  });
};
