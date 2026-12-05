import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Min, Max, IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { CategoryMode } from '@skillgap/prisma';

export class QueryCategoryDto {
  @ApiProperty({ required: false, description: 'Search by name or description' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiProperty({ enum: CategoryMode, required: false })
  @IsOptional()
  @IsEnum(CategoryMode)
  mode?: CategoryMode;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  isTeamBased?: boolean;

  @ApiProperty({ required: false, description: 'Filter by parent ID. Use "root" for top-level categories.' })
  @IsOptional()
  @IsString()
  parentId?: string;

  @ApiProperty({ required: false, default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiProperty({ required: false, default: 10, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 10;
}
