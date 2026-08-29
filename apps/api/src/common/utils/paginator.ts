import { PrismaClient } from "@skillgap/prisma";
import type { PaginatedResult } from "@skillgap/interfaces";

type PrismaModel = keyof PrismaClient;

interface PaginationOptions {
  page?: number;
  perPage?: number;
}


export { PaginatedResult };


export async function paginate<T>(
  source: any, // can be Prisma client or Array
  modelOrData: PrismaModel | T[],
  queryOrOptions: object | PaginationOptions,
  paginationOrUndefined?: PaginationOptions,
): Promise<PaginatedResult<T>> {
  let page: number;
  let perPage: number;

  // Case 1: Prisma usage
  if (typeof modelOrData === 'string') {
    const model = modelOrData as PrismaModel;
    const query = queryOrOptions as object;
    const pagination = paginationOrUndefined || {};

    page = pagination.page || 1;
    perPage = pagination.perPage || 10;
    const skip = (page - 1) * perPage;

    const [data, total] = await Promise.all([
      (source as any)[model].findMany({
        skip,
        take: perPage,
        ...query,
      }),
      (source as any)[model].count({ where: (query as any).where }),
    ]);

    return buildPaginationResponse<T>(data, total, page, perPage);
  }

  // Case 2: Array usage
  const dataArray = modelOrData as T[];
  const pagination = queryOrOptions as PaginationOptions;
  page = pagination.page || 1;
  perPage = pagination.perPage || 10;

  const total = dataArray.length;
  const start = (page - 1) * perPage;
  const end = start + perPage;

  const data = dataArray.slice(start, end);
  return buildPaginationResponse<T>(data, total, page, perPage);
}

// Helper to build consistent response
function buildPaginationResponse<T>(
  data: T[],
  total: number,
  page: number,
  perPage: number,
): PaginatedResult<T> {
  const lastPage = Math.ceil(total / perPage);

  return {
    data,
    meta: {
      total,
      perPage,
      currentPage: page,
      lastPage,
      from: total > 0 ? (page - 1) * perPage + 1 : null,
      to: Math.min(page * perPage, total),
    },
    links: {
      first: 1,
      last: lastPage,
      prev: page > 1 ? page - 1 : null,
      next: page < lastPage ? page + 1 : null,
    },
  };
}
