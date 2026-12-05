import { IsArray, IsString, ArrayMinSize, IsUUID } from 'class-validator';

export class SavePreferredCategoriesDto {
  @IsArray()
  @ArrayMinSize(5, { message: 'Please select at least 5 categories' })
  @IsString({ each: true })
  @IsUUID('4', { each: true })
  categoryIds: string[];
}
