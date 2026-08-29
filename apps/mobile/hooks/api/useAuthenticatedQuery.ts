import { useQuery, useInfiniteQuery, UseQueryOptions, UseInfiniteQueryOptions, QueryKey, InfiniteData } from "@tanstack/react-query";
import { SessionStore } from "@/services/sessionStore";

/**
 * A wrapper around useQuery that automatically adds an authentication check 
 * to the `enabled` option.
 */
export const useAuthenticatedQuery = <
  TQueryFnData = unknown, 
  TError = Error, 
  TData = TQueryFnData, 
  TQueryKey extends QueryKey = QueryKey
>(
  options: UseQueryOptions<TQueryFnData, TError, TData, TQueryKey>
) => {
  return useQuery<TQueryFnData, TError, TData, TQueryKey>({
    ...options,
    enabled: SessionStore.isAuthenticated() && (options.enabled ?? true),
  });
};

/**
 * A wrapper around useInfiniteQuery that automatically adds an authentication check 
 * to the `enabled` option.
 */
export const useAuthenticatedInfiniteQuery = <
  TQueryFnData = unknown, 
  TError = Error, 
  TQueryKey extends QueryKey = QueryKey,
  TPageParam = unknown,
  TData = InfiniteData<TQueryFnData, TPageParam>
>(
  options: UseInfiniteQueryOptions<TQueryFnData, TError, TData, TQueryKey, TPageParam>
) => {
  return useInfiniteQuery<TQueryFnData, TError, TData, TQueryKey, TPageParam>({
    ...options,
    enabled: SessionStore.isAuthenticated() && (options.enabled ?? true),
  });
};
