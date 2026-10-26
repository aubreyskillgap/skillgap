import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { IS_MAINTENANCE_EXEMPT_KEY } from 'src/common/decorators/maintenance-exempt.decorator';
import { IS_PUBLIC_KEY } from 'src/common/decorators/public.decorator';
import { AppVersionController } from './app-version.controller';
import { AppVersionService } from './app-version.service';

const VALID_ENV: Record<string, string> = {
  APP_LATEST_VERSION: '1.0.4',
  APP_MIN_VERSION: '1.0.0',
  APP_IOS_UPDATE_URL: 'https://apps.apple.com/ng/app/skillgap-app/id6760603637',
  APP_ANDROID_UPDATE_URL: 'https://skillgap.co/downloads/app-v1.0.4.apk',
};

function makeService(
  env: Record<string, string | undefined>,
): AppVersionService {
  const config = {
    get: jest.fn((key: string) => env[key]),
  } as unknown as ConfigService;

  return new AppVersionService(config);
}

describe('AppVersionService', () => {
  it('maps a fully configured environment to the release policy', () => {
    const service = makeService(VALID_ENV);

    expect(service.getVersion()).toEqual({
      latestVersion: '1.0.4',
      minimumVersion: '1.0.0',
      updateUrls: {
        ios: 'https://apps.apple.com/ng/app/skillgap-app/id6760603637',
        android: 'https://skillgap.co/downloads/app-v1.0.4.apk',
      },
    });
  });

  it('returns exactly latestVersion, minimumVersion, and updateUrls', () => {
    const service = makeService(VALID_ENV);

    expect(Object.keys(service.getVersion()).sort()).toEqual([
      'latestVersion',
      'minimumVersion',
      'updateUrls',
    ]);
    expect(Object.keys(service.getVersion().updateUrls).sort()).toEqual([
      'android',
      'ios',
    ]);
  });

  it('returns null for every missing value', () => {
    const service = makeService({});

    expect(service.getVersion()).toEqual({
      latestVersion: null,
      minimumVersion: null,
      updateUrls: { ios: null, android: null },
    });
  });

  it('returns null for blank values', () => {
    const service = makeService({
      APP_LATEST_VERSION: '   ',
      APP_MIN_VERSION: '',
      APP_IOS_UPDATE_URL: '  ',
      APP_ANDROID_UPDATE_URL: '',
    });

    expect(service.getVersion()).toEqual({
      latestVersion: null,
      minimumVersion: null,
      updateUrls: { ios: null, android: null },
    });
  });

  it('rejects a malformed version and keeps the valid one', () => {
    const service = makeService({
      ...VALID_ENV,
      APP_LATEST_VERSION: '1.0.x',
    });

    expect(service.getVersion().latestVersion).toBeNull();
    expect(service.getVersion().minimumVersion).toBe('1.0.0');
  });

  it('compares numeric segments so 1.10.0 is accepted as a version', () => {
    const service = makeService({ ...VALID_ENV, APP_LATEST_VERSION: '1.10.0' });

    expect(service.getVersion().latestVersion).toBe('1.10.0');
  });

  it('trims surrounding whitespace from accepted values', () => {
    const service = makeService({
      APP_LATEST_VERSION: '  1.0.4 ',
      APP_MIN_VERSION: ' 1.0.0',
      APP_IOS_UPDATE_URL: ` ${VALID_ENV.APP_IOS_UPDATE_URL} `,
      APP_ANDROID_UPDATE_URL: `${VALID_ENV.APP_ANDROID_UPDATE_URL}  `,
    });

    expect(service.getVersion()).toEqual({
      latestVersion: '1.0.4',
      minimumVersion: '1.0.0',
      updateUrls: {
        ios: VALID_ENV.APP_IOS_UPDATE_URL,
        android: VALID_ENV.APP_ANDROID_UPDATE_URL,
      },
    });
  });

  it('rejects non-https, malformed, and credential-bearing URLs', () => {
    const service = makeService({
      ...VALID_ENV,
      APP_IOS_UPDATE_URL:
        'http://apps.apple.com/ng/app/skillgap-app/id6760603637',
      APP_ANDROID_UPDATE_URL: 'https://user:pass@skillgap.co/downloads/app.apk',
    });

    const result = service.getVersion();
    expect(result.updateUrls.ios).toBeNull();
    expect(result.updateUrls.android).toBeNull();
    expect(result.latestVersion).toBe('1.0.4');
  });

  it('rejects a syntactically invalid URL', () => {
    const service = makeService({
      ...VALID_ENV,
      APP_IOS_UPDATE_URL: 'not-a-url',
    });

    expect(service.getVersion().updateUrls.ios).toBeNull();
  });
});

describe('AppVersionController metadata', () => {
  it('is public and maintenance-exempt at the handler level', () => {
    const handler = AppVersionController.prototype.getVersion;

    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBe(true);
    expect(Reflect.getMetadata(IS_MAINTENANCE_EXEMPT_KEY, handler)).toBe(true);
  });
});
