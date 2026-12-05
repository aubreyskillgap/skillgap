import { useMemo } from "react";
import { Chat } from "@/services/chat";
import { useAuthenticatedInfiniteQuery } from "../useAuthenticatedQuery";
import { queryKeys } from "../keys";

/**
 * Cursor-paginated conversation list (`GET /chat/conversations`).
 *
 * The API returns the pinned keyset `{ data, meta: { nextCursor, hasNextPage } }`
 * ordered most-recent-first by `(lastMessageAt, id)` (plan 04-04), so
 * `getNextPageParam` reads `meta` directly — never a plain-array fallback.
 */
export const useConversations = () => {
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
    queryKey: queryKeys.chats.list(),
    queryFn: ({ pageParam }) =>
      Chat.getConversations(pageParam as string | null),
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasNextPage && lastPage.meta.nextCursor
        ? lastPage.meta.nextCursor
        : undefined,
    initialPageParam: null as string | null,
    staleTime: 1000 * 60, // 60 seconds
  });

  const conversations = useMemo(
    () => data?.pages.flatMap((page) => page.data) ?? [],
    [data],
  );

  return {
    conversations,
    isLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    isError,
    fetchNextPage,
    refetch,
  };
};
