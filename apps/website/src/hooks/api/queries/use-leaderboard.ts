'use client';

import { useQuery } from "@tanstack/react-query";
import apiClient from "@/lib/api/client";
import { API_ENDPOINTS } from "@/lib/api/endpoints";
import { queryKeys } from "../keys";

export interface LeaderboardUser {
  id: string;
  username: string;
  firstname: string;
  lastname: string;
  image: string | null;
  wins: number;
  losses: number;
}

export const useLeaderboard = (pagination = { page: 1, perPage: 20 }) => {
  return useQuery({
    queryKey: [...queryKeys.users.leaderboard, pagination],
    queryFn: async () => {
      const response = await apiClient.get(API_ENDPOINTS.USERS.LEADERBOARD, {
        params: pagination,
      });
      return response.data;
    },
    staleTime: 1000 * 60 * 10, // 10 minutes
    refetchInterval: 10 * 1000,
  });
};
