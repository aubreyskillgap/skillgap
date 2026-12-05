import { IsEnum, IsOptional, IsString, IsArray, ValidateIf } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum PaymentGateway {
  PAYSTACK = 'paystack',
  BACHS = 'bachs',
}

export class UpdatePaymentGatewayDto {
  @ApiProperty({
    enum: PaymentGateway,
    description: 'Active payment gateway for new transactions',
    example: PaymentGateway.BACHS,
  })
  @IsEnum(PaymentGateway)
  paymentGateway: PaymentGateway;

  // Bachs Configuration (required when switching to Bachs)
  @ApiPropertyOptional({
    description: 'Bachs API secret key (sk_sandbox_... or sk_live_...). This is the ONLY key needed - Bachs has no public key.',
    example: 'sk_sandbox_63aa386b_9ec5SB2TOiDieRAfZyf_yNXWWjTPLSP_t5IHsBnyYAA',
  })
  @ValidateIf((o) => o.paymentGateway === PaymentGateway.BACHS)
  @IsString()
  bachsSecretKey?: string;

  @ApiPropertyOptional({
    description: 'Bachs webhook signing secret (whsec_...)',
    example: 'whsec_...',
  })
  @ValidateIf((o) => o.paymentGateway === PaymentGateway.BACHS)
  @IsString()
  bachsWebhookSecret?: string;

  @ApiPropertyOptional({
    enum: ['sandbox', 'live'],
    description: 'Bachs environment (auto-detected from key prefix if omitted)',
    example: 'sandbox',
  })
  @IsOptional()
  @IsEnum(['sandbox', 'live'])
  bachsEnvironment?: 'sandbox' | 'live';

  @ApiPropertyOptional({
    description: 'Supported currencies (NGN, USD, GBP, etc.)',
    example: ['NGN', 'USD'],
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supportedCurrencies?: string[];

  // Paystack Configuration (optional - only for rollback scenarios)
  @ApiPropertyOptional({
    description: 'Paystack secret key (sk_test_... or sk_live_...)',
  })
  @IsOptional()
  @IsString()
  paystackSecretKey?: string;

  @ApiPropertyOptional({
    description: 'Paystack public key (pk_test_... or pk_live_...)',
  })
  @IsOptional()
  @IsString()
  paystackPublicKey?: string;

  @ApiPropertyOptional({
    description: 'Paystack callback URL',
  })
  @IsOptional()
  @IsString()
  paystackCallbackUrl?: string;
}
