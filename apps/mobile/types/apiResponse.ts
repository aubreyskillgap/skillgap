export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  statusCode?: number;
}

export interface ApiErrorResponse {
  success: boolean;
  errorCode: string;
}

export interface Page<TResult> {
  pageSize: number;
  pageNumber: number;
  total: number;
  result: TResult[];
}

export interface PagedApiResponse<T> extends ApiResponse<Page<T>> {}

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    total: number;
    perPage: number;
    currentPage: number;
    lastPage: number;
    from: number | null;
    to: number | null;
  };
  links: {
    first: number;
    last: number;
    prev: number | null;
    next: number | null;
  };
}