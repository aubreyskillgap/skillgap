import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import { API_ENDPOINTS } from "@/lib/api/endpoints";
import { queryKeys } from "../keys";
import type { z } from "zod";
import type { playerSchema } from "../../../app/(main)/dashboard/players/_components/players-schema";

export type Player = z.infer<typeof playerSchema>;

export interface PlayerStats {
    totalPlayers: number;
    playersThisWeek: number;
    activePlayersCount: number;
    activeThisWeek: number;
    blockedPlayers: number;
    disputedPlayers: number;
}

export function usePlayers(filters?: any) {
    return useQuery({
        queryKey: queryKeys.players.list(filters),
        queryFn: async () => {
            const { data } = await apiClient.get<any>(API_ENDPOINTS.DASHBOARD.PLAYERS, {
                params: filters,
            });
            return data;
        },
        refetchInterval: 60 * 1000,
    });
}

export function usePlayer(id: string | null) {
  return useQuery({
    queryKey: queryKeys.players.detail(id as string),
    queryFn: async () => {
      const { data } = await apiClient.get<any>(API_ENDPOINTS.DASHBOARD.PLAYER_DETAIL(id as string));
      return data;
    },
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
  });
}

export function usePlayerStats() {
    return useQuery({
        queryKey: queryKeys.players.stats,
        queryFn: async () => {
            const { data } = await apiClient.get<{ data: PlayerStats }>(API_ENDPOINTS.DASHBOARD.PLAYER_STATS);
            return data?.data;
        },
        staleTime: 5 * 60 * 1000,
    });
}

export const useUpdatePlayerStatus = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, status, reason }: { id: string; status: string; reason?: string }) => {
      const response = await apiClient.patch(API_ENDPOINTS.DASHBOARD.UPDATE_PLAYER_STATUS(id), {
        status,
        reason,
      });
      return response.data;
    },
    onSuccess: (_, { id }) => {
      // Invalidate the specific player detail
      queryClient.invalidateQueries({ queryKey: queryKeys.players.detail(id) });
      
      // Invalidate and refetch all player-related queries (list, stats, etc.)
      queryClient.invalidateQueries({
        queryKey: queryKeys.players.all,
        refetchType: 'all',
      });
      
      // Invalidate dashboard summary
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.summary });
    },
  });
};
