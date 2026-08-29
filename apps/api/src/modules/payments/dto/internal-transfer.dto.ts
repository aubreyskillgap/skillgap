import { IsString, IsNumber, Min, IsOptional, IsNotEmpty } from 'class-validator';

export class InternalTransferDto {
  @IsString()
  @IsNotEmpty()
  recipientId: string;

  @IsNumber()
  @Min(1, { message: 'Inavlid amount' })
  amount: number;

  @IsString()
  @IsOptional()
  note?: string;
}
