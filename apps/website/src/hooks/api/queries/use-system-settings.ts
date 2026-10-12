'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/lib/api/client';
import { API_ENDPOINTS } from '@/lib/api/endpoints';
import { queryKeys } from '../keys';
import type { SystemSettings, UpdateSystemSettingsInput } from '@/types/system-settings';
import type { ApiResponse } from '@/types/auth'; // Reusing ApiResponse if standard
import { toast } from 'sonner';

export const useSystemSettings = () => {
    return useQuery({
        queryKey: queryKeys.systemSettings.all,
        queryFn: async () => {
            const response = await apiClient.get<{ data: SystemSettings }>(API_ENDPOINTS.SYSTEM_SETTINGS.GET);
            return response.data.data;
        },
    });
};

export const useUpdateSystemSettings = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (data: UpdateSystemSettingsInput) => {
            const response = await apiClient.put<{ data: SystemSettings }>(API_ENDPOINTS.SYSTEM_SETTINGS.UPDATE, data);
            return response.data.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: queryKeys.systemSettings.all });
            toast.success('Site contact details updated');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || "Couldn't save site contact details. Please try again.");
        },
    });
};
