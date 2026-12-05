import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { MediaService } from './media.service';
import { SystemSettingsService } from '../system-settings/system-settings.service';

jest.mock('cloudinary', () => ({
  v2: {
    config: jest.fn(),
    uploader: {
      upload_stream: jest.fn(),
      destroy: jest.fn(),
    },
  },
}));

type StoredSettings = {
  cloudinaryCloudName: string | null;
  cloudinaryApiKey: string | null;
  cloudinaryApiSecret: string | null;
};

const ENV_CREDENTIALS = {
  CLOUDINARY_CLOUD_NAME: 'env-cloud',
  CLOUDINARY_API_KEY: 'env-key',
  CLOUDINARY_API_SECRET: 'env-secret',
};

function makeService(stored: StoredSettings) {
  const systemSettings = {
    getSettings: jest.fn().mockResolvedValue(stored),
  } as unknown as SystemSettingsService;
  const config = {
    get: jest.fn(
      (key: string) => ENV_CREDENTIALS[key as keyof typeof ENV_CREDENTIALS],
    ),
  } as unknown as ConfigService;

  return new MediaService(config, systemSettings);
}

async function configureFor(service: MediaService) {
  await (
    service as unknown as { ensureConfigured(): Promise<void> }
  ).ensureConfigured();
}

describe('MediaService credential resolution', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('uses the stored trio when all three fields are present', async () => {
    const service = makeService({
      cloudinaryCloudName: 'db-cloud',
      cloudinaryApiKey: 'db-key',
      cloudinaryApiSecret: 'db-secret',
    });

    await configureFor(service);

    expect(cloudinary.config).toHaveBeenCalledTimes(1);
    expect(cloudinary.config).toHaveBeenCalledWith({
      cloud_name: 'db-cloud',
      api_key: 'db-key',
      api_secret: 'db-secret',
    });
  });

  it('falls back to the whole env trio when the stored secret is missing after a decrypt failure', async () => {
    // Regression: decrypt() returns '' on failure and the old per-field
    // fallback combined the stale DB cloud name/key with the env secret,
    // which Cloudinary rejected as "Invalid Signature" (401).
    const service = makeService({
      cloudinaryCloudName: 'stale-db-cloud',
      cloudinaryApiKey: 'stale-db-key',
      cloudinaryApiSecret: '',
    });

    await configureFor(service);

    expect(cloudinary.config).toHaveBeenCalledTimes(1);
    expect(cloudinary.config).toHaveBeenCalledWith({
      cloud_name: 'env-cloud',
      api_key: 'env-key',
      api_secret: 'env-secret',
    });
  });

  it('never mixes stored and env fields when the stored trio is partial', async () => {
    const service = makeService({
      cloudinaryCloudName: 'stale-db-cloud',
      cloudinaryApiKey: null,
      cloudinaryApiSecret: 'db-secret',
    });

    await configureFor(service);

    expect(cloudinary.config).toHaveBeenCalledWith({
      cloud_name: 'env-cloud',
      api_key: 'env-key',
      api_secret: 'env-secret',
    });
  });

  it('fails loudly when neither source has a complete trio', async () => {
    const config = {
      get: jest.fn(() => undefined),
    } as unknown as ConfigService;
    const systemSettings = {
      getSettings: jest.fn().mockResolvedValue({
        cloudinaryCloudName: null,
        cloudinaryApiKey: null,
        cloudinaryApiSecret: null,
      }),
    } as unknown as SystemSettingsService;
    const unconfigured = new MediaService(config, systemSettings);

    await expect(configureFor(unconfigured)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(cloudinary.config).not.toHaveBeenCalled();
  });
});
