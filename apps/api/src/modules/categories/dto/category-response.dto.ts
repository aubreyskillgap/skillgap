import { Expose, Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { CategoryMode } from '@skillgap/prisma';

export class CategoryResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @Expose()
  id: string;

  @ApiProperty({ example: 'Football' })
  @Expose()
  name: string;

  @ApiProperty({ example: 'https://example.com/image.jpg', nullable: true })
  @Expose()
  image: string;

  @ApiProperty({ example: 'Outdoor team sports', nullable: true })
  @Expose()
  description: string;

  @ApiProperty({ enum: CategoryMode, example: CategoryMode.offline })
  @Expose()
  mode: CategoryMode;

  @ApiProperty({ example: true })
  @Expose()
  isTeamBased: boolean;

  @ApiProperty({ example: null, nullable: true })
  @Expose()
  parentId: string | null;

  @ApiProperty()
  @Expose()
  createdAt: Date;

  @ApiProperty()
  @Expose()
  updatedAt: Date;

  @ApiProperty({ type: () => [CategoryResponseDto], required: false })
  @Expose()
  @Type(() => CategoryResponseDto)
  children?: CategoryResponseDto[];

  @ApiProperty({ 
    required: false,
    example: { contests: 5 }
  })
  @Expose()
  _count?: {
    contests: number;
  };
}

export class CategoryStatsDto {
  @ApiProperty() @Expose() totalCategories: number;
  @ApiProperty() @Expose() parentCategories: number;
  @ApiProperty() @Expose() subcategories: number;
  @ApiProperty() @Expose() categoriesWithContests: number;
  @ApiProperty() @Expose() categoriesWithUsers: number;
  @ApiProperty() @Expose() onlineCategories: number;
  @ApiProperty() @Expose() offlineCategories: number;
  @ApiProperty() @Expose() bothCategories: number;
  @ApiProperty() @Expose() teamBasedCategories: number;
}

export class PaginationMetaDto {
  @ApiProperty() @Expose() total: number;
  @ApiProperty() @Expose() page: number;
  @ApiProperty() @Expose() limit: number;
  @ApiProperty() @Expose() totalPages: number;
}

export class PaginatedCategoryResponseDto {
  @ApiProperty({ type: [CategoryResponseDto] })
  @Expose()
  @Type(() => CategoryResponseDto)
  data: CategoryResponseDto[];

  @ApiProperty({ type: PaginationMetaDto })
  @Expose()
  @Type(() => PaginationMetaDto)
  meta: PaginationMetaDto;
}
