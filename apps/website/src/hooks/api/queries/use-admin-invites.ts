'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/lib/api/client';
import { API_ENDPOINTS } from '@/lib/api/endpoints';
import { queryKeys } from '../keys';

export const useValidateInviteToken = (token: string) => {
  return useQuery({
    queryKey: queryKeys.adminInvites.validate(token),
    queryFn: async () => {
      const response = await apiClient.get<any>(API_ENDPOINTS.ADMIN_INVITES.VALIDATE(token));
      return response.data.data;
    },
    enabled: !!token,
    retry: false,
  });
};

export const useCreateAdminInvite = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: any) => {
      const response = await apiClient.post(API_ENDPOINTS.ADMIN_INVITES.CREATE, data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.rolesPermissionsSummary });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.adminsAll });
    },
  });
};

export const useCompleteAdminInvite = (token: string) => {
  return useMutation({
    mutationFn: async (data: any) => {
      const response = await apiClient.post(API_ENDPOINTS.ADMIN_INVITES.COMPLETE(token), data);
      return response.data;
    },
  });
};
