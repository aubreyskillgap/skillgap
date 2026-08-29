import { Type } from "class-transformer";
import { IsInt, IsOptional, Min } from "class-validator";

export class PaginationDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  perPage: number = 10;

  @IsOptional()
  search?: string;

  @IsOptional()
  type?: string;

  @IsOptional()
  month?: string;

  @IsOptional()
  startDate?: string;

  @IsOptional()
  endDate?: string;

  @IsOptional()
  category?: 'contest' | 'inflow' | 'outflow';

  @IsOptional()
  status?: string;
}
