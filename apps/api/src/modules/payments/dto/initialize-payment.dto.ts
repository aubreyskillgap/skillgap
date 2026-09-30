import { IsEmail, IsNotEmpty, IsNumber, Min } from 'class-validator';

export class InitializePaymentDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  // WR-05: money is Decimal(14,2). More than 2dp lets the gateway kobo
  // (amount * 100, truncated) diverge from the ledger kobo (rounded through
  // Decimal), so settleDeposit would 409 forever and permanently strand a
  // deposit the user actually paid for.
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  amount: number;
}
