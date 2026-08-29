export type CategoryMode = 'online' | 'offline' | 'both';

export interface Category {
  id: string;
  name: string;
  image: string | null;
  description: string | null;
  mode: CategoryMode;
  isTeamBased: boolean;
  parentId: string | null;
  parent?: Category;
  children?: Category[];
  _count?: {
    contests: number;
    users: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedCategories {
  data: Category[];
  meta: PaginationMeta;
}

export interface CategoryStats {
  totalCategories: number;
  parentCategories: number;
  subcategories: number;
  categoriesWithContests: number;
  categoriesWithUsers: number;
  onlineCategories: number;
  offlineCategories: number;
  bothCategories: number;
  teamBasedCategories: number;
}

export interface CreateCategoryInput {
  name: string;
  description?: string;
  mode?: CategoryMode;
  isTeamBased?: boolean;
  parentId?: string;
}

export interface UpdateCategoryInput extends Partial<CreateCategoryInput> {
  id: string;
}

export interface CategoryFilters {
  search?: string;
  mode?: CategoryMode;
  isTeamBased?: boolean;
  parentId?: string | null;
  page?: number;
  limit?: number;
}
