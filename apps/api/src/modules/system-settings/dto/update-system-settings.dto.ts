import { CommissionType } from '@skillgap/prisma';
import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class UpdateSystemSettingsDto {
  @IsNumber()
  @Min(0)
  @IsOptional()
  platformCommission?: number;

  @IsEnum(CommissionType)
  @IsOptional()
  platformCommissionType?: CommissionType;

  @IsNumber()
  @Min(0)
  @IsOptional()
  refereeCommission?: number;

  @IsEnum(CommissionType)
  @IsOptional()
  refereeCommissionType?: CommissionType;

  @IsNumber()
  @Min(0)
  @IsOptional()
  transferCommission?: number;

  @IsEnum(CommissionType)
  @IsOptional()
  transferCommissionType?: CommissionType;

  @IsNumber()
  @Min(0)
  @IsOptional()
  withdrawCommission?: number;

  @IsEnum(CommissionType)
  @IsOptional()
  withdrawCommissionType?: CommissionType;

  @IsNumber()
  @Min(0)
  @IsOptional()
  minDeposit?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  maxDeposit?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  minWithdrawal?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  maxWithdrawal?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  minStake?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  maxStake?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  minTransfer?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  maxTransfer?: number;

  @IsString()
  @IsOptional()
  paystackSecretKey?: string;

  @IsString()
  @IsOptional()
  paystackPublicKey?: string;

  @IsString()
  @IsOptional()
  paystackCallbackUrl?: string;

  @IsString()
  @IsOptional()
  cloudinaryCloudName?: string;

  @IsString()
  @IsOptional()
  cloudinaryApiKey?: string;

  @IsString()
  @IsOptional()
  cloudinaryApiSecret?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  currencyCode?: string;

  @IsBoolean()
  @IsOptional()
  maintenanceMode?: boolean;

  @IsString()
  @IsOptional()
  maintenanceMessage?: string;

  // Site contact & social (Phase 6 / plan 06-02 — WEB-01/WEB-02, D-13).
  // Each field must be present here or the global `forbidNonWhitelisted`
  // ValidationPipe 400s a legitimate admin save (T-06-06).
  @IsString()
  @IsOptional()
  contactPhone?: string;

  @IsString()
  @IsOptional()
  contactEmail?: string;

  @IsString()
  @IsOptional()
  socialX?: string;

  @IsString()
  @IsOptional()
  socialInstagram?: string;

  @IsString()
  @IsOptional()
  socialLinkedin?: string;

  @IsString()
  @IsOptional()
  socialTiktok?: string;
}
