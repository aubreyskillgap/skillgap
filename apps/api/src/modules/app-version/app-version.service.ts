import { Injectable } from '@nestjs/common';
import { SystemSettingsService } from 'src/modules/system-settings/system-settings.service';
import type { AppVersionInfo } from 'src/common/utils/app-version';

export type { AppVersionInfo } from 'src/common/utils/app-version';

/**
 * Quick task 261026-k07 — the public `/app/version` read now delegates to the
 * dashboard-managed policy. `SystemSettingsService.getAppVersionPolicy()`
 * resolves DB first, then the APP_* env fallback, and validates both tiers.
 *
 * The response shape is unchanged from the env-only implementation:
 *   { latestVersion, minimumVersion, updateUrls: { ios, android } }
 */
@Injectable()
export class AppVersionService {
  constructor(private readonly systemSettings: SystemSettingsService) {}

  getVersion(): Promise<AppVersionInfo> {
    return this.systemSettings.getAppVersionPolicy();
  }
}
