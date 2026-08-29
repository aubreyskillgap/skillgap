import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { Readable } from 'stream';
import * as fs from 'fs';
import { SystemSettingsService } from '../system-settings/system-settings.service';

export type UploadType = 'profile' | 'background' | 'image';

@Injectable()
export class MediaService {
  constructor(
    private config: ConfigService,
    private systemSettings: SystemSettingsService,
  ) {}

  private async ensureConfigured() {
    const settings = await this.systemSettings.getSettings();
    cloudinary.config({
      cloud_name: settings.cloudinaryCloudName || this.config.get<string>('CLOUDINARY_CLOUD_NAME'),
      api_key: settings.cloudinaryApiKey || this.config.get<string>('CLOUDINARY_API_KEY'),
      api_secret: settings.cloudinaryApiSecret || this.config.get<string>('CLOUDINARY_API_SECRET'),
    });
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
