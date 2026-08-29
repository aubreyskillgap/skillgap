'use client';

import { useQuery } from '@tanstack/react-query';
import apiClient from '@/lib/api/client';
import { API_ENDPOINTS } from '@/lib/api/endpoints';

export const useCheckUsername = (username: string) => {
  return useQuery({
    queryKey: ['check-username', username],
    queryFn: async () => {
      const response = await apiClient.get<boolean>(API_ENDPOINTS.AUTH.CHECK_USERNAME, {
        params: { username },
      });
      return response.data;
    },
    enabled: username.length >= 3,
    retry: false,
    staleTime: 1000 * 60, // 1 minute
  });
};

export const useCheckPhone = (phone: string) => {
  return useQuery({
    queryKey: ['check-phone', phone],
    queryFn: async () => {
      const response = await apiClient.get<boolean>(API_ENDPOINTS.AUTH.CHECK_PHONE, {
        params: { phone },
      });
      return response.data;
    },
    enabled: phone.length >= 10,
    retry: false,
    staleTime: 1000 * 60, // 1 minute
  });
};
