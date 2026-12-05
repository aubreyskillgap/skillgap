'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/lib/api/client';
import { API_ENDPOINTS } from '@/lib/api/endpoints';
import { queryKeys } from '../keys';

export const usePermissions = (params?: { page?: number; perPage?: number; search?: string }) => {
  return useQuery({
    queryKey: queryKeys.permissions.list(params),
    queryFn: async () => {
      const response = await apiClient.get<any>(API_ENDPOINTS.PERMISSIONS.LIST, {
        params,
      });
      return response.data.data || response.data;
    },
    staleTime: 5 * 60 * 1000,
  });
};

export const useCreatePermission = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { name: string; description?: string; module?: string }) => {
      const response = await apiClient.post(API_ENDPOINTS.PERMISSIONS.LIST, data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.permissions.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.roles.all });
    },
  });
};

export const useUpdatePermission = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: { name?: string; description?: string; module?: string } }) => {
      const response = await apiClient.patch(`${API_ENDPOINTS.PERMISSIONS.LIST}/${id}`, data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.permissions.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.roles.all });
    },
  });
};

export const useDeletePermission = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await apiClient.delete(`${API_ENDPOINTS.PERMISSIONS.LIST}/${id}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.permissions.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.roles.all });
    },
  });
};
