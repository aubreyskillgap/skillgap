import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

/**
 * Query contract shared by `GET /chat/conversations` and
 * `GET /chat/conversations/:id/messages`.
 *
 * `cursor` is an opaque Base64URL keyset cursor validated by the cursor codec
 * in the service; `limit` is bounded (1..50) so a single request cannot force
 * an unbounded scan.
 */
export class HistoryQueryDto {
  @ApiPropertyOptional({
    description: 'Opaque keyset cursor from a previous page',
  })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;
}
