import { IsString, IsNumber } from 'class-validator';

export class CreateEarningDto {
  @IsString()
  day: string;

  @IsNumber()
  amount: number;
}
