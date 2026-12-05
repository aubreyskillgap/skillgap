'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { API_ENDPOINTS } from '@/lib/api/endpoints';
import apiClient from '@/lib/api/client';
import { queryKeys } from '../keys';
import type {
  AudienceUserFilters,
  Broadcast,
  BroadcastFilters,
  BroadcastImageUploadResult,
  CreateBroadcastInput,
  PaginatedAudienceUsers,
  PaginatedBroadcastRecipients,
  PaginatedBroadcasts,
  RecipientCountFilters,
} from '@/types/broadcast';
import type { ApiResponse } from '@/types/auth';

// ============ QUERIES ============

export const useBroadcasts = (filters?: BroadcastFilters) => {
  return useQuery({
    queryKey: queryKeys.broadcasts.list(filters),
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<PaginatedBroadcasts>>(
        API_ENDPOINTS.BROADCASTS.LIST,
        { params: filters },
      );
      return response.data.data!;
    },
    // Auto-refresh while any broadcast is still fanning out (UI-SPEC #6).
    refetchInterval: (query) =>
      query.state.data?.data.some((b) => b.status === 'sending') ? 5000 : false,
  });
};

export const useBroadcast = (id: string) => {
  return useQuery({
    queryKey: queryKeys.broadcasts.detail(id),
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<Broadcast>>(
        API_ENDPOINTS.BROADCASTS.BY_ID(id),
      );
      return response.data.data!;
    },
    enabled: !!id,
    // Auto-refresh only while sending; stops at any terminal status (UI-SPEC #6).
    refetchInterval: (query) =>
      query.state.data?.status === 'sending' ? 5000 : false,
  });
};

export const useBroadcastRecipients = (
  id: string,
  filters?: BroadcastFilters,
) => {
  return useQuery({
    queryKey: [...queryKeys.broadcasts.detail(id), 'recipients', filters] as const,
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<PaginatedBroadcastRecipients>>(
        API_ENDPOINTS.BROADCASTS.RECIPIENTS(id),
        { params: filters },
      );
      return response.data.data!;
    },
    enabled: !!id,
    // Refresh while any user still has a non-terminal (queued) device row. The
    // response is grouped per user, so look at the aggregated counts.
    refetchInterval: (query) =>
      query.state.data?.data.some((recipient) => (recipient.counts?.queued ?? 0) > 0)
        ? 5000
        : false,
  });
};

export const useRecipientCount = (filters: RecipientCountFilters) => {
  return useQuery({
    queryKey: queryKeys.broadcasts.count(filters),
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<{ count: number }>>(
        API_ENDPOINTS.BROADCASTS.COUNT,
        {
          params: filters,
          paramsSerializer: { indexes: null },
        },
      );
      return response.data.data!.count;
    },
  });
};

export const useAudienceUsers = (filters?: AudienceUserFilters) => {
  return useQuery({
    queryKey: queryKeys.broadcasts.audienceUsers(filters),
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<PaginatedAudienceUsers>>(
        API_ENDPOINTS.BROADCASTS.AUDIENCE,
        { params: filters },
      );
      return response.data.data!;
    },
  });
};

// ============ MUTATIONS ============

export const useCreateBroadcast = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateBroadcastInput) => {
      const response = await apiClient.post<ApiResponse<{ id: string; status: string }>>(
        API_ENDPOINTS.BROADCASTS.CREATE,
        input,
      );
      return response.data.data!;
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.broadcasts.all });
      toast.success(variables.scheduledAt ? 'Broadcast scheduled' : 'Broadcast sent');
      void data;
    },
    onError: (error: any) => {
      toast.error(
        error.response?.data?.message ||
          'Broadcast could not be sent. Nothing was queued — please try again.',
      );
    },
  });
};

export const useCancelBroadcast = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await apiClient.post<ApiResponse<Broadcast>>(
        API_ENDPOINTS.BROADCASTS.CANCEL(id),
      );
      return response.data.data!;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.broadcasts.all });
      toast.success('Broadcast cancelled');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Broadcast could not be cancelled');
    },
  });
};

export const useRescheduleBroadcast = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, scheduledAt }: { id: string; scheduledAt: string }) => {
      const response = await apiClient.patch<ApiResponse<Broadcast>>(
        API_ENDPOINTS.BROADCASTS.RESCHEDULE(id),
        { scheduledAt },
      );
      return response.data.data!;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.broadcasts.all });
      toast.success('Broadcast rescheduled');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Broadcast could not be rescheduled');
    },
  });
};

export const useUploadBroadcastImage = () => {
  return useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      const response = await apiClient.post<ApiResponse<BroadcastImageUploadResult>>(
        API_ENDPOINTS.MEDIA.UPLOAD,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      return response.data.data!;
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Image upload failed');
    },
  });
};
