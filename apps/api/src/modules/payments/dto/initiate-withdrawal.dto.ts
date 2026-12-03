import { IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class InitiateWithdrawalDto {
  // WR-06: money is Decimal(14,2). More than 2dp produces a fractional kobo
  // transfer that can never match the rounded ledger row, so reject it at the
  // DTO the same way the deposit path does.
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  amount: number;

  /**
   * WR-05: client-minted per-confirmation idempotency key.
   *
   * `PaymentReference` is globally unique, so a retried `POST /payments/withdraw`
   * carrying the same key resolves to the withdrawal that already exists and never
   * calls the gateway a second time. Optional so an older deployed mobile build
   * (which sends no key) keeps working — it falls back to a server-minted key and
   * is covered by the atomic balance guard instead.
   */
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  @IsOptional()
  idempotencyKey?: string;

  @IsString()
  @IsNotEmpty()
  bankCode: string;

  @IsString()
  @IsNotEmpty()
  accountNumber: string;

  @IsString()
  @IsOptional()
  accountName?: string;

  @IsBoolean()
  @IsOptional()
  saveAccount?: boolean;

  @IsString()
  @IsOptional()
  reason?: string;

  @IsString()
  @IsOptional()
  bankName?: string;
}
