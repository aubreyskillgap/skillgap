import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import apiClient from "@/lib/api/client";
import { API_ENDPOINTS } from "@/lib/api/endpoints";
import { queryKeys } from "../keys";

export interface PaginationDto {
  page: number;
  perPage: number;
  search?: string;
}

export const useAdmins = (pagination: PaginationDto = { page: 1, perPage: 10 }) => {
  return useQuery({
    queryKey: queryKeys.dashboard.admins(pagination),
    queryFn: async () => {
      const { data } = await apiClient.get(API_ENDPOINTS.DASHBOARD.ADMINS, {
        params: pagination,
      });
      return data?.data;
    },
    refetchInterval: 30 * 1000,
    structuralSharing: false,
  });
};

export const useAdminById = (id: string) => {
  return useQuery({
    queryKey: queryKeys.dashboard.adminDetail(id),
    queryFn: async () => {
      const { data } = await apiClient.get(API_ENDPOINTS.DASHBOARD.ADMIN_BY_ID(id));
      return data?.data;
    },
    enabled: !!id,
  });
};

export const useUpdateAdmin = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const response = await apiClient.patch(API_ENDPOINTS.DASHBOARD.UPDATE_ADMIN(id), data);
      return response.data;
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
};

export const useSuspendAdmin = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, status, reason }: { id: string; status: string; reason?: string }) => {
      const response = await apiClient.patch(API_ENDPOINTS.DASHBOARD.SUSPEND_ADMIN(id), {
        status,
        reason,
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
};
export const useRemoveAdmin = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await apiClient.delete(API_ENDPOINTS.DASHBOARD.REMOVE_ADMIN(id));
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
};
