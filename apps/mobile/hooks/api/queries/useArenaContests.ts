import { Contest } from "@/services/contest";
import { useAuthenticatedInfiniteQuery } from "../useAuthenticatedQuery";
import { useMemo } from "react";
import { queryKeys } from "../keys";

export const useArenaContests = (categoryId?: string | null) => {
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isLoading,
    isFetching,
    isFetchingNextPage,
    refetch,
    isRefetching,
  } = useAuthenticatedInfiniteQuery({
    queryKey: queryKeys.contests.openContests(categoryId),
    queryFn: ({ pageParam }) => Contest.getOpenContests(pageParam as number, categoryId),
    getNextPageParam: (lastPage) => {
      return lastPage.links.next ?? undefined;
    },
    initialPageParam: 1,
    staleTime: 1000 * 60 * 2, // 2 minutes
  });

  const contests = useMemo(() => 
    data?.pages.flatMap((page) => page.data) || [], 
    [data]
  );

  return {
    contests,
    isLoading,
    isFetching,
    isFetchingNextPage,
    isRefetching,
    hasNextPage,
    fetchNextPage,
    refetch,
  };
};
