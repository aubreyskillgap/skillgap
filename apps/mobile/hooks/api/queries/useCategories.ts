import { useQuery } from "@tanstack/react-query";
import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";

export const useCategories = (parentId: string | null = null, mode?: 'online' | 'offline' | 'both') => {
  return useQuery({
    queryKey: queryKeys.categories.list(parentId, mode),
    queryFn: async () => {
      const data = await Contest.getCategories(parentId, mode);
      return data ?? [];
    },
    enabled: true, // Always enabled, but we can toggle if needed
  });
};

export const useSubcategories = () => {
  return useQuery({
    queryKey: queryKeys.categories.subcategories,
    queryFn: async () => {
      const data = await Contest.getSubcategories();
      return data ?? [];
    },
    enabled: true,
  });
};
