'use client';

import { useQuery } from '@tanstack/react-query';
import apiClient from '@/lib/api/client';
import { API_ENDPOINTS } from '@/lib/api/endpoints';
import { UserSession } from '@/types/auth';
import { queryKeys } from '../keys';

interface SessionsResponse {
    data: UserSession[];
    meta: {
        total: number;
        page: number;
        limit: number;
    };
}

export const useSessions = (page: number = 1, limit: number = 10) => {
    return useQuery({
        queryKey: queryKeys.auth.sessions(page),
        queryFn: async (): Promise<SessionsResponse> => {
            const response = await apiClient.get<any>(
                API_ENDPOINTS.AUTH.SESSIONS,
                {
                    params: { page, limit },
                },
            );
            return response.data.data;
        },
        staleTime: 1000 * 60 * 2, // 2 minutes
    });
};
