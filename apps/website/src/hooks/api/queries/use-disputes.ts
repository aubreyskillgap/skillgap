import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';
import { API_ENDPOINTS } from '@/lib/api/endpoints';
import { queryKeys } from '@/hooks/api/keys';
import { z } from 'zod';
import { disputeSchema } from '@/app/(main)/dashboard/disputes/_components/disputes-schema';

export type Dispute = z.infer<typeof disputeSchema>;

export interface DisputeStats {
    totalOngoing: number;
    ongoingThisWeek: number;
    totalResolved: number;
    resolvedThisWeek: number;
}

export interface DisputeDetail extends Dispute {
    messages: {
        id: string;
        message: string;
        createdAt: string;
        userId: string | null;
        evidence: string[];
        user: {
            id: string;
            username: string;
            image: string | null;
            roles: string[];
        } | null;
    }[];
}

export function useDisputes(filters?: any) {
    return useQuery({
        queryKey: queryKeys.disputes.list(filters),
        queryFn: async () => {
            const { data } = await apiClient.get<any>(API_ENDPOINTS.DISPUTES.LIST, {
                params: filters,
            });
            const response = data?.data;
            
            if (response.data) {
              response.data = response.data.map((d: any): Dispute => ({
                id: d.id,
                contestId: d.contestId,
                category: d.contest?.category?.name || 'Unknown',
                stake: d.stake,
                date: new Date(d.createdAt).toLocaleDateString('en-GB', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                }) + ' | ' + new Date(d.createdAt).toLocaleTimeString('en-US', {
                    hour: 'numeric',
                    minute: '2-digit',
                }),
                participants: `${d.host?.firstname} ${d.host?.lastname}, ${d.opponent?.firstname} ${d.opponent?.lastname}`,
                referee: d.contest?.referee ? `${d.contest.referee.firstname} ${d.contest.referee.lastname}` : 'None',
                status: d.settled ? 'Resolved' : 'Ongoing',
                settled: d.settled,
                winnerId: d.contest?.winnerId,
                winnerTeamId: d.contest?.winnerTeamId,
                contest: d.contest,
                host: d.host,
                opponent: d.opponent,
                contestParticipants: d.contest?.participants || [],
              }));
            }
            
            return response;
        },
        refetchInterval: 60 * 1000,
    });
}

export function useDisputeStats() {
    return useQuery({
        queryKey: queryKeys.disputes.stats,
        queryFn: async () => {
            const { data } = await apiClient.get<{ data: DisputeStats }>(API_ENDPOINTS.DISPUTES.STATS);
            return data?.data;
        },
        staleTime: 5 * 60 * 1000,
        refetchInterval: 10 * 1000,
    });
}

export function useDispute(id: string) {
    return useQuery({
        queryKey: queryKeys.disputes.detail(id),
        queryFn: async () => {
            const { data } = await apiClient.get<{ data: any }>(API_ENDPOINTS.DISPUTES.BY_ID(id));
            const d = data?.data;
            if (!d) return null;

            return {
                ...d,
                category: d.contest?.category?.name || 'Unknown',
                date: new Date(d.createdAt).toLocaleDateString('en-GB', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                }) + ' | ' + new Date(d.createdAt).toLocaleTimeString('en-US', {
                    hour: 'numeric',
                    minute: '2-digit',
                }),
                participants: `${d.host?.firstname} ${d.host?.lastname}, ${d.opponent?.firstname} ${d.opponent?.lastname}`,
                referee: d.contest?.referee ? `${d.contest.referee.firstname} ${d.contest.referee.lastname}` : 'None',
                status: d.settled ? 'Resolved' : 'Ongoing',
                winnerId: d.contest?.winnerId,
                winnerTeamId: d.contest?.winnerTeamId,
                contestParticipants: d.contest?.participants || [],
            } as DisputeDetail;
        },
        enabled: !!id,
    });
}

export function useSendDisputeMessage() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async ({ id, formData }: { id: string; formData: FormData }) => {
            const { data } = await apiClient.post<{ data: any }>(API_ENDPOINTS.DISPUTES.SEND_MESSAGE(id), formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });
            return data?.data;
        },
        onMutate: async ({ id }) => {
            await queryClient.cancelQueries({ queryKey: queryKeys.disputes.detail(id) });
            const previousData = queryClient.getQueryData(queryKeys.disputes.detail(id));
            
            // Note: Optimistic update is tricky without the full user object to render the message bubble immediately. 
            // We'll rely on the fast server response + WebSocket broadcast. We can just return previousData for rollback.
            return { previousData };
        },
        onSuccess: (newMessage, { id }) => {
            // Append the new message to the cache
            queryClient.setQueryData(queryKeys.disputes.detail(id), (oldData: any) => {
                if (!oldData) return oldData;
                
                const messages = oldData.messages || [];
                const alreadyExists = messages.some((m: any) => m.id === newMessage.id);
                
                if (alreadyExists) return oldData;
                
                return {
                    ...oldData,
                    messages: [...messages, newMessage]
                };
            });
        },
        onError: (err, { id }, context) => {
            if (context?.previousData) {
                queryClient.setQueryData(queryKeys.disputes.detail(id), context.previousData);
            }
        },
    });
}

export function useResolveDispute() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, winnerId, winnerTeamId }: { id: string; winnerId: string; winnerTeamId?: string }) => {
      const { data } = await apiClient.post<{ data: any }>(API_ENDPOINTS.DISPUTES.RESOLVE(id), {
        winnerId,
        winnerTeamId
      });
      return data?.data;
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.disputes.list() });
      queryClient.invalidateQueries({ queryKey: queryKeys.disputes.detail(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.disputes.stats });
    },
  });
}
