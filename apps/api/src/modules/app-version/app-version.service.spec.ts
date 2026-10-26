import 'reflect-metadata';
import { IS_MAINTENANCE_EXEMPT_KEY } from 'src/common/decorators/maintenance-exempt.decorator';
import { IS_PUBLIC_KEY } from 'src/common/decorators/public.decorator';
import type { AppVersionInfo } from 'src/common/utils/app-version';
import { SystemSettingsService } from 'src/modules/system-settings/system-settings.service';
import { AppVersionController } from './app-version.controller';
import { AppVersionService } from './app-version.service';

/**
 * Quick task 261026-k07 — the service is now a thin delegate.
 *
 * Env/DB parsing, precedence, blank fallback, and URL hygiene live in
 * `src/common/utils/app-version.spec.ts` and
 * `system-settings.service.spec.ts`. This spec pins the delegation contract and
 * the exact `/app/version` response keys, plus the route metadata.
 */
const POLICY: AppVersionInfo = {
  latestVersion: '1.0.4',
  minimumVersion: '1.0.0',
  updateUrls: {
    ios: 'https://apps.apple.com/ng/app/skillgap-app/id6760603637',
    android: 'https://skillgap.co/downloads/app-v1.0.4.apk',
  },
};

function makeService(policy: AppVersionInfo = POLICY) {
  const systemSettings = {
    getAppVersionPolicy: jest.fn().mockResolvedValue(policy),
  } as unknown as SystemSettingsService;

  return { service: new AppVersionService(systemSettings), systemSettings };
}

describe('AppVersionService', () => {
  it('delegates to SystemSettingsService.getAppVersionPolicy()', async () => {
    const { service, systemSettings } = makeService();

    await expect(service.getVersion()).resolves.toEqual(POLICY);
    expect(systemSettings.getAppVersionPolicy).toHaveBeenCalledTimes(1);
  });

  it('returns exactly latestVersion, minimumVersion, and updateUrls', async () => {
    const { service } = makeService();
    const version = await service.getVersion();

    expect(Object.keys(version).sort()).toEqual([
      'latestVersion',
      'minimumVersion',
      'updateUrls',
    ]);
    expect(Object.keys(version.updateUrls).sort()).toEqual(['android', 'ios']);
  });

  it('passes through nulls for an unconfigured policy', async () => {
    const { service } = makeService({
      latestVersion: null,
      minimumVersion: null,
      updateUrls: { ios: null, android: null },
    });

    await expect(service.getVersion()).resolves.toEqual({
      latestVersion: null,
      minimumVersion: null,
      updateUrls: { ios: null, android: null },
    });
  });
});

describe('AppVersionController metadata', () => {
  it('is public and maintenance-exempt at the handler level', () => {
    const handler = AppVersionController.prototype.getVersion;

    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBe(true);
    expect(Reflect.getMetadata(IS_MAINTENANCE_EXEMPT_KEY, handler)).toBe(true);
  });
});
