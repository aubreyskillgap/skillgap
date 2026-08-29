import { IsString, IsNumber, IsEmail } from 'class-validator';

export class CreateDonorDto {
  @IsString()
  fullName: string;

  @IsEmail()
  email: string;

  @IsNumber()
  amount: number;

  @IsString()
  reference: string;
}
