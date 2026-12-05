import { IsBoolean, IsOptional } from 'class-validator';

export class UpdatePreferencesDto {
  @IsOptional()
  @IsBoolean()
  openToContest?: boolean;

  @IsOptional()
  @IsBoolean()
  darkMode?: boolean;
}
