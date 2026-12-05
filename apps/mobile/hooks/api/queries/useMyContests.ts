import { Contest, IContest } from "@/services/contest";
import { useAuthenticatedInfiniteQuery } from "../useAuthenticatedQuery";
import { useMemo } from "react";
import { queryKeys } from "../keys";

export const useMyContests = () => {
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isLoading,
    isFetching,
    isFetchingNextPage,
    refetch,
  } = useAuthenticatedInfiniteQuery({
    queryKey: queryKeys.contests.myContests,
    queryFn: ({ pageParam }) => Contest.getMyContests(pageParam as number),
    getNextPageParam: (lastPage) => {
      return lastPage.links.next ?? undefined;
    },
    initialPageParam: 1,
    staleTime: 1000 * 60 * 5, // 5 minutes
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
    hasNextPage,
    fetchNextPage,
    refetch,
  };
};
