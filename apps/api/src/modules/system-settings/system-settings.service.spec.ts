import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SystemSettings } from '@skillgap/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { SystemSettingsService } from './system-settings.service';
import { UpdateSystemSettingsDto } from './dto/update-system-settings.dto';

/**
 * Quick task 261026-k07 — DB-free policy coverage.
 *
 * The service constructor derives encryption key material from
 * SETTINGS_ENCRYPTION_KEY or DATABASE_URL. These specs never touch a database;
 * the env value only satisfies the key-material precondition.
 */
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL =
    'postgresql://user:pass@localhost:5432/skillgap_test';
}

const STORED_DEFAULTS: Partial<SystemSettings> = {
  id: 'default',
  appLatestVersion: null,
  appMinimumVersion: null,
  appIosUpdateUrl: null,
  appAndroidUpdateUrl: null,
};

function makeService(env: Record<string, string | undefined> = {}) {
  const prisma = {
    systemSettings: {
      upsert: jest.fn(),
    },
  } as unknown as PrismaService;
  const config = {
    get: jest.fn((key: string) => env[key]),
  } as unknown as ConfigService;

  const service = new SystemSettingsService(prisma, config);
  const warn = jest.spyOn(
    (service as unknown as { logger: { warn: (msg: string) => void } }).logger,
    'warn',
  );
  warn.mockImplementation(() => undefined);

  return { service, prisma, config, warn };
}

function storedRow(overrides: Partial<SystemSettings> = {}): SystemSettings {
  return { ...STORED_DEFAULTS, ...overrides } as SystemSettings;
}

describe('SystemSettingsService.getAppVersionPolicy', () => {
  it('prefers DB values over the env fallback', async () => {
    const { service } = makeService({
      APP_LATEST_VERSION: '1.0.3',
      APP_MIN_VERSION: '1.0.0',
      APP_IOS_UPDATE_URL: 'https://env.example.com/ios',
      APP_ANDROID_UPDATE_URL: 'https://env.example.com/android',
    });

    jest.spyOn(service, 'getSettings').mockResolvedValue(
      storedRow({
        appLatestVersion: '2.0.0',
        appMinimumVersion: '1.5.0',
        appIosUpdateUrl: 'https://db.example.com/ios',
        appAndroidUpdateUrl: 'https://db.example.com/android',
      }),
    );

    await expect(service.getAppVersionPolicy()).resolves.toEqual({
      latestVersion: '2.0.0',
      minimumVersion: '1.5.0',
      updateUrls: {
        ios: 'https://db.example.com/ios',
        android: 'https://db.example.com/android',
      },
    });
  });

  it('falls back to env when DB values are NULL', async () => {
    const { service } = makeService({
      APP_LATEST_VERSION: '1.0.3',
      APP_MIN_VERSION: '1.0.0',
      APP_IOS_UPDATE_URL:
        'https://apps.apple.com/ng/app/skillgap-app/id6760603637',
      APP_ANDROID_UPDATE_URL: 'https://skillgap.co/downloads/app-v1.0.3.apk',
    });

    jest.spyOn(service, 'getSettings').mockResolvedValue(storedRow());

    await expect(service.getAppVersionPolicy()).resolves.toEqual({
      latestVersion: '1.0.3',
      minimumVersion: '1.0.0',
      updateUrls: {
        ios: 'https://apps.apple.com/ng/app/skillgap-app/id6760603637',
        android: 'https://skillgap.co/downloads/app-v1.0.3.apk',
      },
    });
  });

  it('treats blank DB values as absent and falls through to env', async () => {
    const { service } = makeService({
      APP_LATEST_VERSION: '1.0.3',
      APP_MIN_VERSION: '1.0.0',
      APP_IOS_UPDATE_URL: 'https://env.example.com/ios',
      APP_ANDROID_UPDATE_URL: 'https://env.example.com/android',
    });

    jest.spyOn(service, 'getSettings').mockResolvedValue(
      storedRow({
        appLatestVersion: '   ',
        appMinimumVersion: '',
        appIosUpdateUrl: '  ',
        appAndroidUpdateUrl: '',
      }),
    );

    await expect(service.getAppVersionPolicy()).resolves.toEqual({
      latestVersion: '1.0.3',
      minimumVersion: '1.0.0',
      updateUrls: {
        ios: 'https://env.example.com/ios',
        android: 'https://env.example.com/android',
      },
    });
  });

  it('falls back to env for a non-empty but invalid DB URL and warns', async () => {
    const { service, warn } = makeService({
      APP_ANDROID_UPDATE_URL: 'https://env.example.com/android',
    });

    jest.spyOn(service, 'getSettings').mockResolvedValue(
      storedRow({
        appIosUpdateUrl: 'http://db.example.com/ios',
        appAndroidUpdateUrl: 'https://user:pass@db.example.com/android',
      }),
    );

    const policy = await service.getAppVersionPolicy();

    expect(policy.updateUrls.ios).toBeNull();
    expect(policy.updateUrls.android).toBe('https://env.example.com/android');
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(
        'appIosUpdateUrl in system settings is not a valid https URL',
      ),
    );
  });

  it('attempts the DB tier before the env tier (invalid DB + invalid env -> null)', async () => {
    const { service, warn } = makeService({
      APP_LATEST_VERSION: 'latest',
      APP_IOS_UPDATE_URL: 'http://env.example.com/ios',
    });

    jest.spyOn(service, 'getSettings').mockResolvedValue(
      storedRow({
        appLatestVersion: '1.2.x',
        appIosUpdateUrl: 'not-a-url',
      }),
    );

    const policy = await service.getAppVersionPolicy();

    expect(policy.latestVersion).toBeNull();
    expect(policy.updateUrls.ios).toBeNull();
    // DB warning comes first, then the env warning — proving DB -> env ordering.
    const messages = warn.mock.calls.map((call) => String(call[0]));
    expect(messages[0]).toContain(
      'appLatestVersion in system settings is not a valid app version',
    );
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          'APP_LATEST_VERSION is not a valid app version',
        ),
      ]),
    );
  });

  it('normalizes a leading v on read', async () => {
    const { service } = makeService({});

    jest
      .spyOn(service, 'getSettings')
      .mockResolvedValue(
        storedRow({
          appLatestVersion: ' v2.0.0 ',
          appMinimumVersion: 'V1.9.0',
        }),
      );

    const policy = await service.getAppVersionPolicy();
    expect(policy.latestVersion).toBe('2.0.0');
    expect(policy.minimumVersion).toBe('1.9.0');
  });
});

describe('SystemSettingsService.updateSettings app policy', () => {
  function setup(env: Record<string, string | undefined> = {}) {
    const ctx = makeService(env);
    const stored = storedRow({
      appLatestVersion: '2.0.0',
      appMinimumVersion: '2.0.0',
    });
    jest.spyOn(ctx.service, 'getSettings').mockResolvedValue(stored);
    (ctx.prisma.systemSettings.upsert as jest.Mock).mockImplementation(
      async ({ update }: { update: Record<string, unknown> }) => ({
        ...stored,
        ...update,
      }),
    );
    return { ...ctx, stored };
  }

  it('persists blank values as NULL, never empty strings', async () => {
    const { service, prisma } = setup();

    await service.updateSettings({
      appLatestVersion: '',
      appMinimumVersion: '   ',
      appIosUpdateUrl: '',
      appAndroidUpdateUrl: '  ',
    } as UpdateSystemSettingsDto);

    const update = (prisma.systemSettings.upsert as jest.Mock).mock.calls[0][0]
      .update as Record<string, unknown>;
    expect(update.appLatestVersion).toBeNull();
    expect(update.appMinimumVersion).toBeNull();
    expect(update.appIosUpdateUrl).toBeNull();
    expect(update.appAndroidUpdateUrl).toBeNull();
  });

  it('strips a leading v before persisting a version', async () => {
    const { service, prisma } = setup({});

    await service.updateSettings({
      appLatestVersion: 'v2.1.0',
    } as UpdateSystemSettingsDto);

    const update = (prisma.systemSettings.upsert as jest.Mock).mock.calls[0][0]
      .update as Record<string, unknown>;
    expect(update.appLatestVersion).toBe('2.1.0');
  });

  it('rejects min > latest when both are in the payload', async () => {
    const { service, prisma } = setup({});

    await expect(
      service.updateSettings({
        appLatestVersion: '1.0.3',
        appMinimumVersion: '2.0.0',
      } as UpdateSystemSettingsDto),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.systemSettings.upsert).not.toHaveBeenCalled();
  });

  it('rejects a partial payload whose stored counterpart makes min > latest', async () => {
    const { service, prisma } = setup({});

    await expect(
      service.updateSettings({
        appMinimumVersion: '3.0.0',
      } as UpdateSystemSettingsDto),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.systemSettings.upsert).not.toHaveBeenCalled();
  });

  it('rejects clearing latest when the env-resolved latest is below the stored minimum', async () => {
    const { service, prisma } = setup({ APP_LATEST_VERSION: '1.0.3' });

    await expect(
      service.updateSettings({
        appLatestVersion: '',
      } as UpdateSystemSettingsDto),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.systemSettings.upsert).not.toHaveBeenCalled();
  });

  it('accepts clearing latest when the env-resolved latest satisfies the stored minimum', async () => {
    const { service, prisma } = setup({ APP_LATEST_VERSION: '2.1.0' });

    await service.updateSettings({
      appLatestVersion: '',
    } as UpdateSystemSettingsDto);

    const update = (prisma.systemSettings.upsert as jest.Mock).mock.calls[0][0]
      .update as Record<string, unknown>;
    expect(update.appLatestVersion).toBeNull();
  });

  it('omits absent fields from the upsert so a partial PUT cannot wipe them', async () => {
    const { service, prisma, stored } = setup({});

    await service.updateSettings({
      appMinimumVersion: '1.5.0',
    } as UpdateSystemSettingsDto);

    const upsertArgs = (prisma.systemSettings.upsert as jest.Mock).mock
      .calls[0][0] as {
      update: Record<string, unknown>;
    };
    // Amendment: an absent field keeps the stored value — it must not be
    // written (and certainly not written as NULL).
    expect(upsertArgs.update).not.toHaveProperty('appLatestVersion');
    expect(upsertArgs.update).not.toHaveProperty('appIosUpdateUrl');
    expect(upsertArgs.update).not.toHaveProperty('appAndroidUpdateUrl');
    expect(upsertArgs.update.appMinimumVersion).toBe('1.5.0');

    // And the effective policy still serves the stored latest.
    const policy = await service.getAppVersionPolicy();
    expect(policy.latestVersion).toBe(stored.appLatestVersion);
    expect(policy.latestVersion).toBe('2.0.0');
  });

  it('keeps a stored value when the field is absent from the payload', async () => {
    const { service, prisma } = setup({});

    await service.updateSettings({
      appLatestVersion: '3.0.0',
    } as UpdateSystemSettingsDto);

    const update = (prisma.systemSettings.upsert as jest.Mock).mock.calls[0][0]
      .update as Record<string, unknown>;
    expect(update).not.toHaveProperty('appMinimumVersion');
  });
});

describe('SystemSettingsService.getPublicSettings app links', () => {
  it('exposes appLinks only (no versions) resolved DB -> env', async () => {
    const { service } = makeService({
      APP_IOS_UPDATE_URL: 'https://env.example.com/ios',
      APP_ANDROID_UPDATE_URL: 'https://env.example.com/android',
    });

    jest.spyOn(service, 'getSettings').mockResolvedValue(
      storedRow({
        appAndroidUpdateUrl: 'https://db.example.com/android',
      }),
    );

    const publicSettings = await service.getPublicSettings();

    expect(publicSettings.appLinks).toEqual({
      ios: 'https://env.example.com/ios',
      android: 'https://db.example.com/android',
    });
    expect(publicSettings).not.toHaveProperty('latestVersion');
    expect(publicSettings).not.toHaveProperty('minimumVersion');
    expect(Object.keys(publicSettings).sort()).toEqual([
      'appLinks',
      'contactEmail',
      'contactPhone',
      'socials',
    ]);
    expect(Object.keys(publicSettings.appLinks).sort()).toEqual([
      'android',
      'ios',
    ]);
  });
});
