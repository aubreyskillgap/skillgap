import { useQuery } from "@tanstack/react-query";
import apiClient from "@/lib/api/client";
import { API_ENDPOINTS } from "@/lib/api/endpoints";

import { queryKeys } from "../keys";

export const useRolesPermissionsSummary = () => {
  return useQuery({
    queryKey: queryKeys.dashboard.rolesPermissionsSummary,
    queryFn: async () => {
      const { data } = await apiClient.get(API_ENDPOINTS.DASHBOARD.ROLES_PERMISSIONS_SUMMARY);
      return data?.data;
    },
  });
};
