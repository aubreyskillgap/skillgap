'use client';

import { useQuery } from '@tanstack/react-query';
import apiClient from '@/lib/api/client';
import { API_ENDPOINTS } from '@/lib/api/endpoints';
import { TokenStorage } from '@/lib/auth/token-storage';
import { UserStorage } from '@/lib/auth/user-storage';
import { User } from '@/types/auth';
import { queryKeys } from '../keys';

export const useCurrentUser = () => {
    return useQuery({
        queryKey: queryKeys.auth.currentUser,
        queryFn: async (): Promise<User> => {
            const response = await apiClient.get<any>(API_ENDPOINTS.USERS.ME);
            return response.data.data;
        },
        enabled: TokenStorage.isAuthenticated(),
        initialData: () => UserStorage.getUser() || undefined,
        staleTime: 1000 * 60 * 5, // 5 minutes
        refetchInterval: (query) => {
            const user = query.state.data;
            // Only poll if we have a user and they are not blocked/deleted
            return user && user.status !== 'blocked' && !user.deletedAt ? 1000 * 30 : false;
        },
        retry: 1,
    });
};
