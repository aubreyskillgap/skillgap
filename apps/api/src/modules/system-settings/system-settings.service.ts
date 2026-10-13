import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { UpdateSystemSettingsDto } from './dto/update-system-settings.dto';
import { CommissionType, SystemSettings } from '@skillgap/prisma';
import * as crypto from 'crypto';

@Injectable()
export class SystemSettingsService {
  private readonly encryptionKey: Buffer;
  
  // In-memory cache
  private cachedSettings: SystemSettings | null = null;
  private cacheExpiresAt: number = 0;
  private readonly CACHE_TTL_MS = 60 * 1000; // 60 seconds

  constructor(private prisma: PrismaService) {
    // WR-05: derive the AES key from an EXPLICIT secret when provided, otherwise
    // from DATABASE_URL for backwards compatibility with values already
    // encrypted at rest. There is intentionally NO hardcoded fallback constant:
    // a known key would silently weaken credential-at-rest protection if the
    // env were ever unset (the same class of bug as a JWT fallback secret).
    const secretInput =
      process.env.SETTINGS_ENCRYPTION_KEY || process.env.DATABASE_URL;
    if (!secretInput) {
      throw new Error(
        'SystemSettingsService: no encryption key material available. ' +
          'Set SETTINGS_ENCRYPTION_KEY (preferred) or DATABASE_URL.',
      );
    }
    this.encryptionKey = crypto.createHash('sha256').update(secretInput).digest();
  }

  // Basic AES-256-CBC encryption
  private encrypt(text: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', this.encryptionKey, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return `${iv.toString('hex')}:${encrypted}`;
  }

  // Basic AES-256-CBC decryption
  private decrypt(text: string): string {
    if (!text || !text.includes(':')) return text; // Not encrypted or malformed
    try {
      const textParts = text.split(':');
      const iv = Buffer.from(textParts.shift() as string, 'hex');
      const encryptedText = Buffer.from(textParts.join(':'), 'hex');
      const decipher = crypto.createDecipheriv('aes-256-cbc', this.encryptionKey, iv);
      let decrypted = decipher.update(encryptedText as any, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      return decrypted;
    } catch (e) {
      console.error('Failed to decrypt system setting value');
      return ''; // Return empty rather than crashing if encryption keys change
    }
  }

  async getSettings() {
    // Return cache if valid
    if (this.cachedSettings && Date.now() < this.cacheExpiresAt) {
      return this.cachedSettings;
    }

    let settings = await this.prisma.systemSettings.upsert({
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

    // Update cache
    this.cachedSettings = settings;
    this.cacheExpiresAt = Date.now() + this.CACHE_TTL_MS;

    return settings;
  }

  async updateSettings(dto: UpdateSystemSettingsDto) {
    const dataToUpdate: any = { ...dto };

    // Encrypt sensitive fields
    if (dataToUpdate.paystackSecretKey) {
      dataToUpdate.paystackSecretKey = this.encrypt(dataToUpdate.paystackSecretKey);
    }
    if (dataToUpdate.cloudinaryApiSecret) {
      dataToUpdate.cloudinaryApiSecret = this.encrypt(dataToUpdate.cloudinaryApiSecret);
    }

    const settings = await this.prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: dataToUpdate,
      create: {
        id: 'default',
        ...dataToUpdate,
      },
    });

    // Decrypt returning fields
    if (settings.paystackSecretKey) {
      settings.paystackSecretKey = this.decrypt(settings.paystackSecretKey);
    }
    if (settings.cloudinaryApiSecret) {
      settings.cloudinaryApiSecret = this.decrypt(settings.cloudinaryApiSecret);
    }

    // Update cache instantly
    this.cachedSettings = settings;
    this.cacheExpiresAt = Date.now() + this.CACHE_TTL_MS;

    return settings;
  }

  /**
   * Helper to calculate a commission value based on type
   */
  calculateCommission(amount: number, rate: number, type: CommissionType | string): number {
    return type === 'percentage' ? amount * (rate / 100) : rate;
  }

  /**
   * WEB-01 / WEB-02 / D-14: secret-free public read for the marketing site.
   *
   * An EXPLICIT field pick from the cached settings — NEVER a spread of the
   * `SystemSettings` row — so `paystackSecretKey` / `cloudinaryApiSecret` (and
   * any future credential column) can never leak to an anonymous caller
   * (T-06-04). Only the non-secret contact/social values are exposed.
   */
  async getPublicSettings() {
    const s = await this.getSettings();
    return {
      contactPhone: s.contactPhone ?? null,
      contactEmail: s.contactEmail ?? null,
      socials: {
        x: s.socialX ?? null,
        instagram: s.socialInstagram ?? null,
        linkedin: s.socialLinkedin ?? null,
        tiktok: s.socialTiktok ?? null,
      },
    };
  }
}
