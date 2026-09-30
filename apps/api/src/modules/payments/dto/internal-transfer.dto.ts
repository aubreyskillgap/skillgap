import { IsString, IsNumber, Min, IsOptional, IsNotEmpty } from 'class-validator';

export class InternalTransferDto {
  @IsString()
  @IsNotEmpty()
  recipientId: string;

  // WR-05: money is 2dp everywhere. `initialize-payment` and
  // `initiate-withdrawal` already enforce this; the internal transfer must too,
  // or a fractional-kobo ledger row can be written.
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1, { message: 'Invalid amount' })
  amount: number;

  @IsString()
  @IsOptional()
  note?: string;
}
