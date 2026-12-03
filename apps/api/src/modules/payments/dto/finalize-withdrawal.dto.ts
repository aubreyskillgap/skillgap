import { IsNotEmpty, IsString } from 'class-validator';

export class FinalizeWithdrawalDto {
  @IsString()
  @IsNotEmpty()
  transfer_code: string;

  @IsString()
  @IsNotEmpty()
  otp: string;
}
