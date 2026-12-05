import { useRef } from 'react';

/**
 * useInfiniteScroll: Custom hook for infinite scrolling in React Native (FlatList)
 * 
 * @param fetchNextPage - Function to fetch the next page of data
 * @param hasNextPage - Whether there are more pages to fetch
 * @param isLoading - If data is currently being loaded
 * @param isFetchingNextPage - If the next page is currently being fetched
 */
export function useInfiniteScroll(
  fetchNextPage: () => void,
  hasNextPage: boolean | undefined,
  isFetchingNextPage: boolean,
  isLoading: boolean = false
) {
  const onEndReachedCalledDuringMomentum = useRef(false);

  const onMomentumScrollBegin = () => {
    onEndReachedCalledDuringMomentum.current = false;
  };

  const onEndReached = () => {
    if (
      !onEndReachedCalledDuringMomentum.current &&
      hasNextPage &&
      !isFetchingNextPage &&
      !isLoading
    ) {
      fetchNextPage();
      onEndReachedCalledDuringMomentum.current = true;
    }
  };

  return {
    onEndReached,
    onMomentumScrollBegin,
  };
}
