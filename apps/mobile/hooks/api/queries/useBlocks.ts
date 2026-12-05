import { useAuthenticatedQuery } from "../useAuthenticatedQuery";
import { queryKeys } from "../keys";
import { BlocksService } from "@/services/blocks";

export const useBlocks = (page: number = 1, perPage: number = 10) => {
  return useAuthenticatedQuery({
    queryKey: [...queryKeys.blocks.list(), { page, perPage }],
    queryFn: () => BlocksService.getBlockedUsers(page, perPage),
    staleTime: 5 * 60 * 1000,
  });
};
