import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { CategoryMode } from '@skillgap/prisma';

export class CreateCategoryDto {
  @ApiProperty({ example: 'Football' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: 'Outdoor team sports', required: false })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ example: 'https://example.com/image.jpg', required: false })
  @IsString()
  @IsOptional()
  image: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000', required: false })
  @IsUUID()
  @IsOptional()
  parentId?: string;

  @ApiProperty({ enum: CategoryMode, default: CategoryMode.offline, required: false })
  @IsEnum(CategoryMode)
  @IsOptional()
  mode?: CategoryMode = CategoryMode.offline;

  @ApiProperty({ default: false, required: false })
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  isTeamBased?: boolean = false;
}
