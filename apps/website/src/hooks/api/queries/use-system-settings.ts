'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import apiClient from '@/lib/api/client';
import { API_ENDPOINTS } from '@/lib/api/endpoints';
import { TokenStorage } from '@/lib/auth/token-storage';
import { queryKeys } from '../keys';
import type { SystemSettings, UpdateSystemSettingsInput } from '@/types/system-settings';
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
    const router = useRouter();

    return useMutation({
        mutationFn: async (data: UpdateSystemSettingsInput) => {
            const response = await apiClient.put<{ data: SystemSettings }>(API_ENDPOINTS.SYSTEM_SETTINGS.UPDATE, data);
            return response.data.data;
        },
        onSuccess: async () => {
            queryClient.invalidateQueries({ queryKey: queryKeys.systemSettings.all });

            // The marketing footer/policy read these values through a tagged
            // `revalidate: 300` server cache. Purge that tag so the next normal
            // load/navigation shows the new contact details instead of serving
            // the pre-save payload until the TTL expires (or a hard refresh).
            // Best-effort: the save already succeeded, so a failed purge must
            // never surface as a save error.
            try {
                const accessToken = TokenStorage.getAccessToken();
                await fetch('/api/revalidate/public-settings', {
                    method: 'POST',
                    headers: accessToken
                        ? { Authorization: `Bearer ${accessToken}` }
                        : undefined,
                    cache: 'no-store',
                });
            } catch (error) {
                if (process.env.NEXT_PUBLIC_DEBUG_AUTH === 'true') {
                    console.warn('[system-settings] public-settings cache purge failed', error);
                }
            }

            // Drop this client's Router Cache so an in-app navigation to a
            // marketing page does not reuse the pre-purge RSC payload.
            router.refresh();

            toast.success('Site contact details updated');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.message || "Couldn't save site contact details. Please try again.");
        },
    });
};
