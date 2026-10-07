import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

/**
 * Query contract for `GET /users/directory` (D-03/D-04).
 *
 * `cursor` is an opaque Base64URL keyset cursor validated by `decodeCursor` in
 * the service; `limit` is bounded (1..50) so a single request cannot force an
 * unbounded scan (USERS-01, security V5 / pagination DoS).
 */
export class DirectoryQueryDto {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;
}
