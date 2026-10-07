import { useMemo } from "react";
import { User } from "@/services/user";
import { useAuthenticatedInfiniteQuery } from "../useAuthenticatedQuery";
import { queryKeys } from "../keys";

/**
 * Cursor-paginated player directory (`useDirectory`), D-02..D-08.
 *
 * Parameterless by design: the directory is a single infinite list, so the
 * carousel and the full-screen players page share one query. Stops at the
 * final page (`meta.hasNextPage` false / `meta.nextCursor` null) so the client
 * never issues one extra empty fetch.
 */
export const useDirectory = () => {
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isLoading,
    isFetching,
    isFetchingNextPage,
    isError,
    refetch,
  } = useAuthenticatedInfiniteQuery({
    queryKey: queryKeys.users.directory,
    queryFn: ({ pageParam }) => User.getDirectory(pageParam as string | null),
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasNextPage && lastPage.meta.nextCursor
        ? lastPage.meta.nextCursor
        : undefined,
    initialPageParam: null as string | null,
    staleTime: 1000 * 60, // 60 seconds
  });

  const players = useMemo(
    () => data?.pages.flatMap((page) => page.data) ?? [],
    [data],
  );

  return {
    players,
    isLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    isError,
    fetchNextPage,
    refetch,
  };
};
