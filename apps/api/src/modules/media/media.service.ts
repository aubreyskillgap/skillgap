import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { Readable } from 'stream';
import * as fs from 'fs';
import { SystemSettingsService } from '../system-settings/system-settings.service';

export type UploadType = 'profile' | 'background' | 'image';

type CloudinaryCredentials = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
};

/** Env var / DB column backing each credential field, for diagnostics. */
const ENV_NAMES = {
  cloudName: 'CLOUDINARY_CLOUD_NAME',
  apiKey: 'CLOUDINARY_API_KEY',
  apiSecret: 'CLOUDINARY_API_SECRET',
} as const;

const STORED_NAMES = {
  cloudName: 'cloudinaryCloudName',
  apiKey: 'cloudinaryApiKey',
  apiSecret: 'cloudinaryApiSecret',
} as const;

const isComplete = (credentials: CloudinaryCredentials): boolean =>
  Boolean(credentials.cloudName && credentials.apiKey && credentials.apiSecret);

const missingFields = (
  credentials: CloudinaryCredentials,
  labels: Record<keyof CloudinaryCredentials, string>,
): string[] =>
  (Object.keys(labels) as Array<keyof CloudinaryCredentials>)
    .filter((field) => !credentials[field])
    .map((field) => labels[field]);

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private config: ConfigService,
    private systemSettings: SystemSettingsService,
  ) {}

  private async ensureConfigured() {
    const credentials = await this.resolveCredentials();
    cloudinary.config({
      cloud_name: credentials.cloudName,
      api_key: credentials.apiKey,
      api_secret: credentials.apiSecret,
    });
  }

  /**
   * Resolve ONE coherent credential set — never a field-by-field mix.
   *
   * The previous `settings.x || env.X` fallback per field could combine a
   * stale DB `cloud_name`/`api_key` with the env `api_secret` (a failed decrypt
   * returns `''`), which Cloudinary rejects as `Invalid Signature` (401).
   * Now: a complete DB trio wins; otherwise the complete env trio is used; if
   * neither trio is complete we fail with an actionable 503 instead of sending
   * a request that can only come back as an opaque provider 401.
   */
  private async resolveCredentials(): Promise<CloudinaryCredentials> {
    const settings = await this.systemSettings.getSettings();
    const fromSettings: CloudinaryCredentials = {
      cloudName: (settings.cloudinaryCloudName ?? '').trim(),
      apiKey: (settings.cloudinaryApiKey ?? '').trim(),
      apiSecret: (settings.cloudinaryApiSecret ?? '').trim(),
    };
    if (isComplete(fromSettings)) return fromSettings;

    const fromEnv: CloudinaryCredentials = {
      cloudName: (
        this.config.get<string>('CLOUDINARY_CLOUD_NAME') ?? ''
      ).trim(),
      apiKey: (this.config.get<string>('CLOUDINARY_API_KEY') ?? '').trim(),
      apiSecret: (
        this.config.get<string>('CLOUDINARY_API_SECRET') ?? ''
      ).trim(),
    };
    if (isComplete(fromEnv)) {
      const stored = missingFields(fromSettings, STORED_NAMES);
      if (stored.length < Object.keys(STORED_NAMES).length) {
        this.logger.warn(
          `Stored Cloudinary credentials are incomplete (missing: ${stored.join(
            ', ',
          )}). Using the CLOUDINARY_* environment credentials instead. ` +
            'Re-save the Cloudinary credentials in Admin > Settings to fix the stored values.',
        );
      }
      return fromEnv;
    }

    const missing = missingFields(fromEnv, ENV_NAMES);
    throw new ServiceUnavailableException(
      `Media uploads are not configured. Cloudinary credentials are incomplete (missing: ${missing.join(
        ', ',
      )}). Set them in Admin > Settings or via environment variables.`,
    );
  }

  async uploadImage(
    data: Buffer | string,
    type: UploadType = 'image',
  ): Promise<UploadApiResponse> {
    await this.ensureConfigured();
    const transformations =
      type === 'profile'
        ? [{ width: 400, height: 400, crop: 'fill', gravity: 'face' }]
        : type === 'background'
          ? [{ width: 1920, height: 400, crop: 'fill' }]
          : [];

    const folder =
      type === 'profile'
        ? 'profile-photos'
        : type === 'background'
          ? 'background-photos'
          : 'image';

    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder,
          transformation: transformations,
          resource_type: 'auto',
        },
        (error, result) => {
          if (error) return reject(error);
          resolve(result);
        },
      );

      if (typeof data === 'string') {
        fs.createReadStream(data).pipe(uploadStream);
      } else {
        const readableStream = Readable.from(data);
        readableStream.pipe(uploadStream);
      }
    });
  }

  async deleteImage(publicId: string): Promise<void> {
    await this.ensureConfigured();
    await cloudinary.uploader.destroy(publicId);
  }

  extractPublicId(url: string): string | null {
    if (!url) return null;
    const parts = url.split('/');
    const filename = parts[parts.length - 1];
    return filename.split('.')[0];
  }
}
