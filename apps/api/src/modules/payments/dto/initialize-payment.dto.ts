import { IsEmail, IsNotEmpty, IsNumber, Min } from 'class-validator';

export class InitializePaymentDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsNumber()
  @Min(1)
  amount: number;
}
