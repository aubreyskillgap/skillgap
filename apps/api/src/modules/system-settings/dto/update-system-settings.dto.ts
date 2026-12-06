import { CommissionType } from '@skillgap/prisma';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  IsAppReleaseUrl,
  IsAppVersionRangeValid,
} from './app-version-range.validator';
import {
  APP_VERSION_MESSAGE,
  APP_VERSION_PATTERN,
} from 'src/common/utils/app-version';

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

  // Bachs credentials (NEW - Phase 1A)
  @IsString()
  @IsOptional()
  bachsSecretKey?: string;

  @IsString()
  @IsOptional()
  bachsWebhookSecret?: string;

  @IsEnum(['sandbox', 'live'])
  @IsOptional()
  bachsEnvironment?: 'sandbox' | 'live';

  // Bachs feature flags (Phase 1A / D-19)
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  supportedCurrencies?: string[];

  @IsBoolean()
  @IsOptional()
  useBachsForDeposits?: boolean;

  @IsBoolean()
  @IsOptional()
  useBachsForWithdrawals?: boolean;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  bachsRolloutPercentage?: number;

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
  @ValidateIf((o: UpdateSystemSettingsDto) => o.contactPhone !== '')
  @Matches(/^[+\d][\d\s]{6,}$/, {
    message:
      'contactPhone must be a valid phone number, e.g. +234 90 3972 8166',
  })
  contactPhone?: string;

  @IsOptional()
  @ValidateIf((o: UpdateSystemSettingsDto) => o.contactEmail !== '')
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @ValidateIf((o: UpdateSystemSettingsDto) => o.socialX !== '')
  @IsUrl({ protocols: ['https'], require_protocol: true })
  socialX?: string;

  @IsOptional()
  @ValidateIf((o: UpdateSystemSettingsDto) => o.socialInstagram !== '')
  @IsUrl({ protocols: ['https'], require_protocol: true })
  socialInstagram?: string;

  @IsOptional()
  @ValidateIf((o: UpdateSystemSettingsDto) => o.socialLinkedin !== '')
  @IsUrl({ protocols: ['https'], require_protocol: true })
  socialLinkedin?: string;

  @IsOptional()
  @ValidateIf((o: UpdateSystemSettingsDto) => o.socialTiktok !== '')
  @IsUrl({ protocols: ['https'], require_protocol: true })
  socialTiktok?: string;

  // Region gating (Phase 7 / plan 07-03 — WEB-03 criterion #3, D-07).
  // Each field must be present here or the global `forbidNonWhitelisted`
  // ValidationPipe 400s a legitimate admin save (T-07-08), and the website form
  // posts ALL fields on save (Pitfall 9). `allowedCountries` is an ISO 3166-1
  // alpha-2 list; an empty array is a valid save meaning allow-all while gating
  // is enabled (D-08, EDGE `empty`). T-07-09: the API is the trust boundary —
  // codes are format-validated here, not only in the client form; the guard also
  // upper-cases at comparison. `regionGatingEnabled` defaults false (D-08).
  //
  // WR-05: `@IsOptional()` treats `null` as absent, so a hostile client posting
  // `{"allowedCountries": null}` / `{"regionGatingEnabled": null}` passed the
  // DTO and then 500'd at the Prisma layer (non-nullable columns). Use
  // `@ValidateIf((_o, value) => value !== undefined)` instead: a MISSING field
  // still skips validation (stays optional) but an explicit `null` proceeds to
  // the validators below and is rejected with a 400.
  @ValidateIf((_o, value) => value !== undefined)
  @IsArray()
  @IsString({ each: true })
  @Matches(/^[A-Z]{2}$/, {
    each: true,
    message: 'allowedCountries must be ISO 3166-1 alpha-2 codes',
  })
  allowedCountries?: string[];

  @ValidateIf((_o, value) => value !== undefined)
  @IsBoolean()
  regionGatingEnabled?: boolean;

  // Quick task 261026-k07 — mobile release policy (dashboard-managed).
  //
  // NULL/'' means "fall back to the APP_* env value". Each field must be
  // declared here or the global `forbidNonWhitelisted` pipe 400s a legitimate
  // all-fields admin save. Versions accept an optional leading `v` (normalized
  // to the canonical form in the service); URLs must be absolute https without
  // embedded credentials (T-k07-01). The cross-field guard is fast feedback
  // only — the service re-checks min<=latest against the merged DB+env policy.
  @IsOptional()
  @ValidateIf((o: UpdateSystemSettingsDto) => o.appLatestVersion !== '')
  @Matches(APP_VERSION_PATTERN, {
    message: `appLatestVersion ${APP_VERSION_MESSAGE}`,
  })
  appLatestVersion?: string;

  @IsOptional()
  @ValidateIf((o: UpdateSystemSettingsDto) => o.appMinimumVersion !== '')
  @Matches(APP_VERSION_PATTERN, {
    message: `appMinimumVersion ${APP_VERSION_MESSAGE}`,
  })
  @IsAppVersionRangeValid()
  appMinimumVersion?: string;

  @IsOptional()
  @ValidateIf((o: UpdateSystemSettingsDto) => o.appIosUpdateUrl !== '')
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @IsAppReleaseUrl()
  appIosUpdateUrl?: string;

  @IsOptional()
  @ValidateIf((o: UpdateSystemSettingsDto) => o.appAndroidUpdateUrl !== '')
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @IsAppReleaseUrl()
  appAndroidUpdateUrl?: string;
}
