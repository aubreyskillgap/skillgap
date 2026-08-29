import { IsString, IsOptional } from 'class-validator';

export class CreateNotificationDto {
  @IsString()
  header: string;

  @IsString()
  info: string;

  @IsString()
  type: string;

  @IsString()
  @IsOptional()
  contestId?: string;

  @IsString()
  @IsOptional()
  transactionId?: string;
}
