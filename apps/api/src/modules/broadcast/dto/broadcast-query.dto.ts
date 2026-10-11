import { PaginationDto } from 'src/common/dto/pagination.dto';

/**
 * Pagination query for the broadcast history list (D-22). Extends the shared
 * pagination DTO so `page`/`perPage` coercion + bounds are consistent repo-wide.
 */
export class BroadcastQueryDto extends PaginationDto {}
