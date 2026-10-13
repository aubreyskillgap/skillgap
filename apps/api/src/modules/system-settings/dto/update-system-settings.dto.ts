import { CommissionType } from '@skillgap/prisma';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Min,
  ValidateIf,
} from 'class-validator';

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
  //
  // WR-02: the API is the trust boundary. The website form's client-side
  // schemas are NOT sufficient because these values are persisted and then
  // interpolated into anchor hrefs on the public site, so each is
  // format-validated here. An empty string is the admin form's "cleared" value
  // (dashboard/system-settings/page.tsx), so validation is skipped for '' only;
  // `@IsOptional()` continues to skip null/undefined.
  @IsOptional()
  @ValidateIf((o) => o.contactPhone !== '')
  @Matches(/^[+\d][\d\s]{6,}$/, {
    message: 'contactPhone must be a valid phone number, e.g. +234 90 3972 8166',
  })
  contactPhone?: string;

  @IsOptional()
  @ValidateIf((o) => o.contactEmail !== '')
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @ValidateIf((o) => o.socialX !== '')
  @IsUrl({ protocols: ['https'], require_protocol: true })
  socialX?: string;

  @IsOptional()
  @ValidateIf((o) => o.socialInstagram !== '')
  @IsUrl({ protocols: ['https'], require_protocol: true })
  socialInstagram?: string;

  @IsOptional()
  @ValidateIf((o) => o.socialLinkedin !== '')
  @IsUrl({ protocols: ['https'], require_protocol: true })
  socialLinkedin?: string;

  @IsOptional()
  @ValidateIf((o) => o.socialTiktok !== '')
  @IsUrl({ protocols: ['https'], require_protocol: true })
  socialTiktok?: string;
}
