'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/lib/api/client';
import { API_ENDPOINTS } from '@/lib/api/endpoints';
import { queryKeys } from '../keys';
import type { 
  Category, 
  PaginatedCategories, 
  CategoryStats, 
  CategoryFilters,
  CreateCategoryInput,
  UpdateCategoryInput
} from '@/types/category';
import type { ApiResponse } from '@/types/auth';
import { toast } from 'sonner';

// ============ QUERIES ============

export const useCategories = (filters?: CategoryFilters) => {
  return useQuery({
    queryKey: queryKeys.categories.list(filters),
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<PaginatedCategories>>(API_ENDPOINTS.CATEGORIES.LIST, {
        params: filters,
      });
      return response.data.data!;
    },
  });
};

export const useCategory = (id: string) => {
  return useQuery({
    queryKey: queryKeys.categories.detail(id),
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<Category>>(API_ENDPOINTS.CATEGORIES.BY_ID(id));
      return response.data.data!;
    },
    enabled: !!id,
  });
};

export const useCategoryTree = () => {
  return useQuery({
    queryKey: queryKeys.categories.tree,
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<Category[]>>(API_ENDPOINTS.CATEGORIES.TREE);
      return response.data.data!;
    },
  });
};

export const useCategoryStats = () => {
  return useQuery({
    queryKey: queryKeys.categories.stats,
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<CategoryStats>>(API_ENDPOINTS.CATEGORIES.STATS);
      return response.data.data!;
    },
  });
};

export const useTrendingCategories = () => {
  return useQuery({
    queryKey: queryKeys.categories.trending,
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<Category[]>>(API_ENDPOINTS.CATEGORIES.TRENDING);
      return response.data.data!;
    },
  });
};

// ============ MUTATIONS ============

export const useCreateCategory = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ data, image }: { data: CreateCategoryInput; image?: File }) => {
      const formData = new FormData();
      Object.entries(data).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          formData.append(key, String(value));
        }
      });
      if (image) formData.append('image', image);

      const response = await apiClient.post<ApiResponse<Category>>(API_ENDPOINTS.CATEGORIES.CREATE, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return response.data.data!;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
      toast.success('Category created successfully');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to create category');
    },
  });
};

export const useUpdateCategory = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data, image }: { id: string; data: Partial<CreateCategoryInput>; image?: File }) => {
      const formData = new FormData();
      Object.entries(data).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          formData.append(key, String(value));
        }
      });
      if (image) formData.append('image', image);

      const response = await apiClient.patch<ApiResponse<Category>>(API_ENDPOINTS.CATEGORIES.UPDATE(id), formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return response.data.data!;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.detail(variables.id) });
      toast.success('Category updated successfully');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to update category');
    },
  });
};

export const useDeleteCategory = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(API_ENDPOINTS.CATEGORIES.DELETE(id));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
      toast.success('Category deleted successfully');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to delete category');
    },
  });
};
