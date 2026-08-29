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
