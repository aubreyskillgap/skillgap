import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from 'src/prisma/prisma.service';
import { UpdateSystemSettingsDto } from './dto/update-system-settings.dto';
import { CommissionType, Prisma, SystemSettings } from '@skillgap/prisma';
import {
  AppVersionInfo,
  compareAppVersions,
  parseAppUrl,
  parseAppVersion,
} from 'src/common/utils/app-version';
import * as crypto from 'crypto';

type AppSettingField =
  | 'appLatestVersion'
  | 'appMinimumVersion'
  | 'appIosUpdateUrl'
  | 'appAndroidUpdateUrl';

type DraftKind = 'version' | 'url';

const APP_SETTING_FIELDS: ReadonlyArray<[AppSettingField, DraftKind]> = [
  ['appLatestVersion', 'version'],
  ['appMinimumVersion', 'version'],
  ['appIosUpdateUrl', 'url'],
  ['appAndroidUpdateUrl', 'url'],
];

@Injectable()
export class SystemSettingsService {
  private readonly logger = new Logger(SystemSettingsService.name);
  private readonly encryptionKey: Buffer;
  // WR-07: keys that may previously have been used to encrypt values at rest.
  // Tried in order after `encryptionKey` on read so that introducing the
  // preferred SETTINGS_ENCRYPTION_KEY does not silently invalidate ciphertext
  // written under the legacy sha256(DATABASE_URL) key (which would otherwise
  // surface as a decrypt failure and silently blank the credential).
  private readonly legacyDecryptionKeys: Buffer[] = [];

  // In-memory cache
  //
  // WR-03 (KNOWN LIMITATION): this cache is PER-PROCESS. `updateSettings`
  // refreshes it instantly only on the instance that handled the admin PUT;
  // every other instance (horizontal scale / rolling deploy) keeps serving the
  // previous value for up to `CACHE_TTL_MS`. That is harmless for cosmetic
  // settings, but `allowedCountries` / `regionGatingEnabled` gate money
  // movement (RegionGuard), so enabling the gate — or editing the allow-list —
  // can take up to 60 s to propagate fleet-wide, and direct DB writes
  // (seed/scripts) are not seen until expiry. If the gate must be exact across
  // instances, replace this with a shared (Redis) cache plus pub/sub
  // invalidation, or read the two region fields uncached on the gated path.
  private cachedSettings: SystemSettings | null = null;
  private cacheExpiresAt: number = 0;
  private readonly CACHE_TTL_MS = 60 * 1000; // 60 seconds

  constructor(
    private prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    // WR-05: derive the AES key from an EXPLICIT secret when provided, otherwise
    // from DATABASE_URL for backwards compatibility with values already
    // encrypted at rest. There is intentionally NO hardcoded fallback constant:
    // a known key would silently weaken credential-at-rest protection if the
    // env were ever unset (the same class of bug as a JWT fallback secret).
    const preferredSecret = process.env.SETTINGS_ENCRYPTION_KEY;
    const legacySecret = process.env.DATABASE_URL;
    const secretInput = preferredSecret || legacySecret;
    if (!secretInput) {
      throw new Error(
        'SystemSettingsService: no encryption key material available. ' +
          'Set SETTINGS_ENCRYPTION_KEY (preferred) or DATABASE_URL.',
      );
    }
    this.encryptionKey = this.deriveKey(secretInput);

    // WR-07: when an explicit SETTINGS_ENCRYPTION_KEY is configured alongside
    // DATABASE_URL, keep the legacy DATABASE_URL-derived key available for reads
    // so pre-existing ciphertext remains decryptable. New writes always use the
    // preferred key; values are transparently re-encrypted on their next write.
    if (preferredSecret && legacySecret) {
      const legacyKey = this.deriveKey(legacySecret);
      if (!legacyKey.equals(this.encryptionKey)) {
        this.legacyDecryptionKeys.push(legacyKey);
      }
    }
  }

  private deriveKey(secret: string): Buffer {
    return crypto.createHash('sha256').update(secret).digest();
  }

  // Basic AES-256-CBC encryption
  private encrypt(text: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', this.encryptionKey, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return `${iv.toString('hex')}:${encrypted}`;
  }

  // Basic AES-256-CBC decryption. Tries the current key first, then any retired
  // legacy key (WR-07) so rotating SETTINGS_ENCRYPTION_KEY never silently blanks
  // stored credentials.
  private decrypt(text: string): string {
    if (!text || !text.includes(':')) return text; // Not encrypted or malformed
    const textParts = text.split(':');
    const iv = Buffer.from(textParts.shift() ?? '', 'hex');
    const encryptedText = Buffer.from(textParts.join(':'), 'hex');
    for (const key of [this.encryptionKey, ...this.legacyDecryptionKeys]) {
      try {
        const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
        let decrypted = decipher.update(encryptedText).toString('utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
      } catch {
        // Wrong key for this ciphertext — try the next candidate.
      }
    }
    console.error('Failed to decrypt system setting value');
    return ''; // Return empty rather than crashing if encryption keys change
  }

  async getSettings() {
    // Return cache if valid
    if (this.cachedSettings && Date.now() < this.cacheExpiresAt) {
      return this.cachedSettings;
    }

    const settings = await this.prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });

    // Decrypt sensitive fields
    if (settings.paystackSecretKey) {
      settings.paystackSecretKey = this.decrypt(settings.paystackSecretKey);
    }
    if (settings.cloudinaryApiSecret) {
      settings.cloudinaryApiSecret = this.decrypt(settings.cloudinaryApiSecret);
    }
    // Decrypt Bachs keys (Phase 1A)
    if (settings.bachsSecretKey) {
      settings.bachsSecretKey = this.decrypt(settings.bachsSecretKey);
    }
    if (settings.bachsWebhookSecret) {
      settings.bachsWebhookSecret = this.decrypt(settings.bachsWebhookSecret);
    }

    // Update cache
    this.cachedSettings = settings;
    this.cacheExpiresAt = Date.now() + this.CACHE_TTL_MS;

    return settings;
  }

  async updateSettings(dto: UpdateSystemSettingsDto) {
    const dataToUpdate: Prisma.SystemSettingsUncheckedUpdateInput = { ...dto };

    // Encrypt sensitive fields. WR-07: a blank/missing secret means "leave the
    // stored value unchanged", never "erase it". The admin form posts every
    // field on save and a decrypt failure also yields '', so without this a key
    // change followed by a form save would persist '' over the stored ciphertext
    // and permanently destroy the credential.
    const paystackSecretKey = dataToUpdate.paystackSecretKey;
    if (typeof paystackSecretKey === 'string' && paystackSecretKey) {
      dataToUpdate.paystackSecretKey = this.encrypt(paystackSecretKey);
    } else {
      delete dataToUpdate.paystackSecretKey;
    }
    const cloudinaryApiSecret = dataToUpdate.cloudinaryApiSecret;
    if (typeof cloudinaryApiSecret === 'string' && cloudinaryApiSecret) {
      dataToUpdate.cloudinaryApiSecret = this.encrypt(cloudinaryApiSecret);
    } else {
      delete dataToUpdate.cloudinaryApiSecret;
    }

    // Phase 1A: Encrypt Bachs secrets
    const bachsSecretKey = dataToUpdate.bachsSecretKey;
    if (typeof bachsSecretKey === 'string' && bachsSecretKey) {
      dataToUpdate.bachsSecretKey = this.encrypt(bachsSecretKey);
    } else {
      delete dataToUpdate.bachsSecretKey;
    }
    const bachsWebhookSecret = dataToUpdate.bachsWebhookSecret;
    if (typeof bachsWebhookSecret === 'string' && bachsWebhookSecret) {
      dataToUpdate.bachsWebhookSecret = this.encrypt(bachsWebhookSecret);
    } else {
      delete dataToUpdate.bachsWebhookSecret;
    }

    const stored = await this.getSettings();

    // T-k07-03: validate min<=latest against the MERGED effective policy, not
    // just the payload. A cleared field ('' -> NULL) must resolve through the
    // env tier, so this runs before the normalized fields are written.
    this.assertReleasePolicyConsistent(dto, stored);

    // Pitfall 1: never persist '' as a "cleared" value. Blank/whitespace
    // normalizes to NULL so the read path falls back to APP_*.
    for (const [field, kind] of APP_SETTING_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(dto, field)) {
        dataToUpdate[field] = this.normalizeDraft(kind, dto[field]);
      } else {
        delete dataToUpdate[field];
      }
    }

    const settings = await this.prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: dataToUpdate,
      create: {
        id: 'default',
        ...(dataToUpdate as Prisma.SystemSettingsUncheckedCreateInput),
      },
    });

    // Decrypt returning fields
    if (settings.paystackSecretKey) {
      settings.paystackSecretKey = this.decrypt(settings.paystackSecretKey);
    }
    if (settings.cloudinaryApiSecret) {
      settings.cloudinaryApiSecret = this.decrypt(settings.cloudinaryApiSecret);
    }
    // Phase 1A: Decrypt Bachs keys
    if (settings.bachsSecretKey) {
      settings.bachsSecretKey = this.decrypt(settings.bachsSecretKey);
    }
    if (settings.bachsWebhookSecret) {
      settings.bachsWebhookSecret = this.decrypt(settings.bachsWebhookSecret);
    }

    // Update cache instantly
    this.cachedSettings = settings;
    this.cacheExpiresAt = Date.now() + this.CACHE_TTL_MS;

    return settings;
  }

  /**
   * Helper to calculate a commission value based on type
   */
  calculateCommission(
    amount: number,
    rate: number,
    type: CommissionType,
  ): number {
    return type === 'percentage' ? amount * (rate / 100) : rate;
  }

  /**
   * Quick task 261026-k07 — effective mobile release policy.
   *
   * DB first, env fallback. Blank/NULL DB values always fall through; a
   * non-empty but invalid DB value is logged (column/source only, never the
   * value) and falls through too, so a manual DB edit can never disable update
   * prompts while a valid env value exists. Returns the same shape the public
   * `/app/version` route has always served.
   */
  async getAppVersionPolicy(): Promise<AppVersionInfo> {
    let settings: SystemSettings | null = null;
    try {
      settings = await this.getSettings();
    } catch (error) {
      // The route is maintenance-exempt and serves an obsolete build that must
      // still learn it needs to update. A transient DB outage must not 500 it:
      // fall through to the env tier, which is the same bootstrap source.
      this.logger.warn(
        `system settings unavailable for app version policy; using APP_* env: ${(error as Error).message}`,
      );
    }

    const s = settings;
    return {
      latestVersion: this.resolveVersion(
        'appLatestVersion',
        'APP_LATEST_VERSION',
        s?.appLatestVersion,
      ),
      minimumVersion: this.resolveVersion(
        'appMinimumVersion',
        'APP_MIN_VERSION',
        s?.appMinimumVersion,
      ),
      updateUrls: {
        ios: this.resolveUrl(
          'appIosUpdateUrl',
          'APP_IOS_UPDATE_URL',
          s?.appIosUpdateUrl,
        ),
        android: this.resolveUrl(
          'appAndroidUpdateUrl',
          'APP_ANDROID_UPDATE_URL',
          s?.appAndroidUpdateUrl,
        ),
      },
    };
  }

  /** DB tier -> env tier for a version, validated at both tiers. */
  private resolveVersion(
    column: string,
    envKey: string,
    stored: string | null | undefined,
  ): string | null {
    const dbRaw = typeof stored === 'string' ? stored.trim() : '';
    if (dbRaw) {
      const parsed = parseAppVersion(dbRaw);
      if (parsed) {
        return parsed;
      }
      this.logger.warn(
        `${column} in system settings is not a valid app version; falling back to ${envKey}`,
      );
    }

    const envRaw = this.config.get<string>(envKey)?.trim() ?? '';
    if (!envRaw) {
      return null;
    }
    const parsedEnv = parseAppVersion(envRaw);
    if (!parsedEnv) {
      this.logger.warn(`${envKey} is not a valid app version`);
      return null;
    }
    return parsedEnv;
  }

  /** DB tier -> env tier for an https URL, validated at both tiers. */
  private resolveUrl(
    column: string,
    envKey: string,
    stored: string | null | undefined,
  ): string | null {
    const dbRaw = typeof stored === 'string' ? stored.trim() : '';
    if (dbRaw) {
      const parsed = parseAppUrl(dbRaw);
      if (parsed) {
        return parsed;
      }
      this.logger.warn(
        `${column} in system settings is not a valid https URL; falling back to ${envKey}`,
      );
    }

    const envRaw = this.config.get<string>(envKey)?.trim() ?? '';
    if (!envRaw) {
      return null;
    }
    const parsedEnv = parseAppUrl(envRaw);
    if (!parsedEnv) {
      this.logger.warn(`${envKey} is not a valid https URL`);
      return null;
    }
    return parsedEnv;
  }

  /**
   * Trim + `v`-strip versions; map ''/whitespace/null/undefined to `null`.
   * Never returns `undefined`, so "present but cleared" stays distinguishable
   * from "absent" when the merged policy is computed.
   */
  private normalizeDraft(kind: DraftKind, value: unknown): string | null {
    if (typeof value !== 'string') {
      return null;
    }
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }
    if (kind === 'version') {
      const canonical = trimmed.replace(/^[vV]/, '');
      return canonical || null;
    }
    return trimmed;
  }

  /**
   * T-k07-03: reject `minimum > latest` on the MERGED (draft + stored + env)
   * policy. Presence — not value truthiness — decides whether a draft field
   * replaces the stored one: a cleared field (`''` -> normalized `null`) must
   * resolve through the env tier instead of resurrecting the stored value.
   */
  private assertReleasePolicyConsistent(
    dto: UpdateSystemSettingsDto,
    stored: SystemSettings,
  ): void {
    const has = (field: AppSettingField): boolean =>
      Boolean(Object.prototype.hasOwnProperty.call(dto, field));

    // Only an app-policy edit can introduce or repair an inconsistency. An
    // unrelated save (e.g. turning maintenance off) must never be blocked by a
    // stale/inconsistent APP_* env pair it does not touch.
    if (!APP_SETTING_FIELDS.some(([field]) => has(field))) {
      return;
    }

    const merged = (field: AppSettingField): string | null | undefined =>
      has(field) ? dto[field] : stored[field];

    const latest = this.resolveVersion(
      'appLatestVersion',
      'APP_LATEST_VERSION',
      merged('appLatestVersion'),
    );
    const minimum = this.resolveVersion(
      'appMinimumVersion',
      'APP_MIN_VERSION',
      merged('appMinimumVersion'),
    );

    if (latest && minimum && compareAppVersions(minimum, latest) > 0) {
      throw new BadRequestException(
        'appMinimumVersion must be less than or equal to appLatestVersion',
      );
    }
  }

  /**
   * WEB-01 / WEB-02 / D-14: secret-free public read for the marketing site.
   *
   * An EXPLICIT field pick from the cached settings — NEVER a spread of the
   * `SystemSettings` row — so `paystackSecretKey` / `cloudinaryApiSecret` (and
   * any future credential column) can never leak to an anonymous caller
   * (T-06-04). Only the non-secret contact/social values are exposed, plus the
   * two mobile download URLs (never the version policy).
   */
  async getPublicSettings() {
    const s = await this.getSettings();
    const appVersion = await this.getAppVersionPolicy();
    return {
      contactPhone: s.contactPhone ?? null,
      contactEmail: s.contactEmail ?? null,
      socials: {
        x: s.socialX ?? null,
        instagram: s.socialInstagram ?? null,
        linkedin: s.socialLinkedin ?? null,
        tiktok: s.socialTiktok ?? null,
      },
      // Quick task 261026-k07 / T-k07-02: URLs only, resolved DB -> env so a
      // cleared column never removes the public download link.
      appLinks: {
        ios: appVersion.updateUrls.ios,
        android: appVersion.updateUrls.android,
      },
    };
  }

  /**
   * Phase 1A: Update payment gateway configuration
   * 
   * Validates Bachs keys if switching to Bachs, updates gateway selection,
   * and maintains audit trail of changes.
   * 
   * @param dto Payment gateway configuration including keys and gateway selection
   * @param changedBy User ID or email of admin making the change
   * @returns Updated settings with decrypted keys
   */
  async updatePaymentGateway(dto: any, changedBy: string) {
    const dataToUpdate: Prisma.SystemSettingsUncheckedUpdateInput = {};

    // Update gateway selection
    if (dto.paymentGateway) {
      dataToUpdate.paymentGateway = dto.paymentGateway;
      dataToUpdate.paymentGatewayChangedAt = new Date();
      dataToUpdate.paymentGatewayChangedBy = changedBy;
    }

    // Encrypt and update Bachs keys if provided
    if (dto.bachsSecretKey) {
      dataToUpdate.bachsSecretKey = this.encrypt(dto.bachsSecretKey);
    }
    if (dto.bachsWebhookSecret) {
      dataToUpdate.bachsWebhookSecret = this.encrypt(dto.bachsWebhookSecret);
    }
    if (dto.bachsEnvironment) {
      dataToUpdate.bachsEnvironment = dto.bachsEnvironment;
    }
    if (dto.supportedCurrencies) {
      dataToUpdate.supportedCurrencies = dto.supportedCurrencies;
    }

    // Optionally update Paystack keys (for rollback scenarios)
    if (dto.paystackSecretKey) {
      dataToUpdate.paystackSecretKey = this.encrypt(dto.paystackSecretKey);
    }
    if (dto.paystackPublicKey) {
      dataToUpdate.paystackPublicKey = dto.paystackPublicKey;
    }
    if (dto.paystackCallbackUrl) {
      dataToUpdate.paystackCallbackUrl = dto.paystackCallbackUrl;
    }

    // Validate: If switching to Bachs, ensure required keys are present
    if (dto.paymentGateway === 'bachs') {
      const current = await this.getSettings();
      const hasSecretKey = dto.bachsSecretKey || current.bachsSecretKey;
      const hasWebhookSecret = dto.bachsWebhookSecret || current.bachsWebhookSecret;

      if (!hasSecretKey) {
        throw new BadRequestException(
          'Bachs secret key is required when activating Bachs gateway'
        );
      }
      if (!hasWebhookSecret) {
        throw new BadRequestException(
          'Bachs webhook secret is required when activating Bachs gateway'
        );
      }
    }

    const settings = await this.prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: dataToUpdate,
      create: {
        id: 'default',
        ...(dataToUpdate as Prisma.SystemSettingsUncheckedCreateInput),
      },
    });

    // Decrypt returning fields
    if (settings.paystackSecretKey) {
      settings.paystackSecretKey = this.decrypt(settings.paystackSecretKey);
    }
    if (settings.bachsSecretKey) {
      settings.bachsSecretKey = this.decrypt(settings.bachsSecretKey);
    }
    if (settings.bachsWebhookSecret) {
      settings.bachsWebhookSecret = this.decrypt(settings.bachsWebhookSecret);
    }
    if (settings.cloudinaryApiSecret) {
      settings.cloudinaryApiSecret = this.decrypt(settings.cloudinaryApiSecret);
    }

    // Update cache instantly
    this.cachedSettings = settings;
    this.cacheExpiresAt = Date.now() + this.CACHE_TTL_MS;

    this.logger.log(
      `Payment gateway changed to ${dto.paymentGateway} by ${changedBy}`
    );

    return settings;
  }

  /**
   * Phase 1A: Test Bachs API connection
   * 
   * Validates that a Bachs API key works by making a test API call to get account info.
   * Does NOT save the key - this is for validation only.
   * 
   * @param secretKey Bachs API secret key to test
   * @returns Connection test result with environment and balance info
   */
  async testBachsConnection(secretKey: string) {
    try {
      // Dynamically import Bachs SDK (avoid loading it globally)
      const { Bachs } = await import('@bachs/sdk');
      
      const bachs = new Bachs({ 
        apiKey: secretKey,
        environment: 'sandbox' as 'sandbox' | 'production',
      });

      // Test the connection by listing payments (simpler than accounts.get)
      const payments = await bachs.payments.list({ limit: 1 });

      return {
        success: true,
        environment: null, // Bachs SDK doesn't expose environment directly
        message: 'Connected to Bachs successfully',
        // Don't expose full balance details, just confirm connectivity
        hasBalance: payments && payments.items && payments.items.length >= 0,
      };
    } catch (error: any) {
      this.logger.error('Bachs connection test failed', error);
      
      // Parse common error types
      let message = 'Connection failed';
      if (error.message?.includes('401') || error.message?.includes('Unauthorized')) {
        message = 'Invalid API key - authentication failed';
      } else if (error.message?.includes('timeout')) {
        message = 'Connection timeout - check network or Bachs API status';
      } else if (error.message) {
        message = error.message;
      }

      return {
        success: false,
        environment: null,
        message,
      };
    }
  }

  /**
   * Phase 1A: Get active payment gateway
   * 
   * Quick lookup for which gateway is currently handling new transactions.
   * Used by payments service to route deposits/withdrawals.
   * 
   * @returns Current payment gateway ('paystack' | 'bachs')
   */
  async getActivePaymentGateway(): Promise<'paystack' | 'bachs'> {
    const settings = await this.getSettings();
    return (settings.paymentGateway as 'paystack' | 'bachs') || 'paystack';
  }
}
