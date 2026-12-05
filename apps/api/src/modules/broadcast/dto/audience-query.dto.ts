import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { AUDIENCE_SEGMENTS, AudienceSegment } from '../types/audience';

export class AudienceQueryDto {
  @ApiProperty({ required: false, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiProperty({ required: false, default: 20, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  perPage: number = 20;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  search?: string;
}

export class RecipientCountQueryDto {
  @ApiProperty({ enum: AUDIENCE_SEGMENTS, required: false, default: 'all' })
  @IsOptional()
  @IsIn(AUDIENCE_SEGMENTS)
  segment: AudienceSegment = 'all';

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === null) return undefined;
    return (Array.isArray(value) ? value : [value]) as string[];
  })
  @IsUUID('4', { each: true })
  userIds?: string[];
}
