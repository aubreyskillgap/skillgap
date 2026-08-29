import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';
import { API_ENDPOINTS } from '@/lib/api/endpoints';
import { queryKeys } from '../keys';
import { Dispute } from './use-disputes';

export interface DashboardSummary {
    stats: {
        totalPlayers: number;
        playersInPeriod: number;
        totalReferees: number;
        refereesInPeriod: number;
        totalDisputes: number;
        disputesInPeriod: number;
    };
    leaderboard: {
        id: string;
        name: string;
        handle: string;
        avatar: string;
        score: number;
    }[];
    disputes: Dispute[];
    earnings: {
        naira: {
            total: number;
            daily: { date: string; amount: number }[];
        };
        coins: {
            total: number;
            daily: { date: string; amount: number }[];
        };
        availableYears: number[];
    };
    regionalUsers: {
        country: string;
        count: number;
        percentage: number;
    }[];
}

export function useDashboard(
    period: 'weekly' | 'monthly' | 'yearly' = 'weekly',
    year?: number,
    month?: number,
    week?: number,
) {
    return useQuery({
        queryKey: [...queryKeys.dashboard.summary, period, year, month, week],
        queryFn: async () => {
            const { data } = await apiClient.get<{ data: DashboardSummary }>(
                API_ENDPOINTS.DASHBOARD.SUMMARY,
                { params: { period, year, month, week } }
            );
            return data.data;
        },
        placeholderData: keepPreviousData,
        staleTime: 2 * 60 * 1000,
        refetchInterval: 10 * 1000,
    });
}

export function useDashboardStats(period: 'weekly' | 'monthly' | 'yearly' = 'weekly') {
    return useQuery({
        queryKey: [...queryKeys.dashboard.summary, 'stats', period],
        queryFn: async () => {
            const { data } = await apiClient.get<{ data: DashboardSummary }>(
                API_ENDPOINTS.DASHBOARD.SUMMARY,
                { params: { period } }
            );
            return data.data.stats;
        },
        placeholderData: keepPreviousData,
        staleTime: 2 * 60 * 1000,
    });
}

export function useDashboardRegionalUsers(period: 'weekly' | 'monthly' | 'yearly' = 'weekly') {
    return useQuery({
        queryKey: [...queryKeys.dashboard.summary, 'regional-users', period],
        queryFn: async () => {
            const { data } = await apiClient.get<{ data: DashboardSummary }>(
                API_ENDPOINTS.DASHBOARD.SUMMARY,
                { params: { period } }
            );
            return data.data.regionalUsers;
        },
        placeholderData: keepPreviousData,
        staleTime: 2 * 60 * 1000,
    });
}

export function useDashboardLeaderboard() {
    return useQuery({
        queryKey: [...queryKeys.dashboard.summary, 'leaderboard'],
        queryFn: async () => {
            const { data } = await apiClient.get<{ data: DashboardSummary }>(
                API_ENDPOINTS.DASHBOARD.SUMMARY
            );
            return data.data.leaderboard;
        },
        placeholderData: keepPreviousData,
        staleTime: 2 * 60 * 1000,
    });
}

export function useDashboardDisputes() {
    return useQuery({
        queryKey: [...queryKeys.dashboard.summary, 'disputes'],
        queryFn: async () => {
            const { data } = await apiClient.get<{ data: DashboardSummary }>(
                API_ENDPOINTS.DASHBOARD.SUMMARY
            );
            return data.data.disputes;
        },
        placeholderData: keepPreviousData,
        staleTime: 2 * 60 * 1000,
    });
}

export function useDashboardEarnings(year: number, month?: number, week?: number) {
    return useQuery({
        queryKey: [...queryKeys.dashboard.summary, 'earnings', year, month, week],
        queryFn: async () => {
            const { data } = await apiClient.get<{ data: DashboardSummary }>(
                API_ENDPOINTS.DASHBOARD.SUMMARY,
                { params: { year, month, week } }
            );
            return data.data.earnings;
        },
        placeholderData: keepPreviousData,
        staleTime: 2 * 60 * 1000,
    });
}
