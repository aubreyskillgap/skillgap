import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface AppVersionInfo {
  latestVersion: string | null;
  minimumVersion: string | null;
  updateUrls: { ios: string | null; android: string | null };
}

// Marketing version only: 1, 1.2, 1.2.3, optionally with -prerelease/+build.
const VERSION_RE = /^\d+(\.\d+){0,3}([+-][0-9A-Za-z.-]+)?$/;

@Injectable()
export class AppVersionService {
  private readonly logger = new Logger(AppVersionService.name);

  constructor(private readonly config: ConfigService) {}

  getVersion(): AppVersionInfo {
    return {
      latestVersion: this.version('APP_LATEST_VERSION'),
      minimumVersion: this.version('APP_MIN_VERSION'),
      updateUrls: {
        ios: this.url('APP_IOS_UPDATE_URL'),
        android: this.url('APP_ANDROID_UPDATE_URL'),
      },
    };
  }

  private version(key: string): string | null {
    const raw = this.config.get<string>(key)?.trim();
    if (!raw) {
      return null;
    }
    if (!VERSION_RE.test(raw)) {
      this.logger.warn(`${key} is not a semantic version: ${raw}`);
      return null;
    }
    return raw;
  }

  private url(key: string): string | null {
    const raw = this.config.get<string>(key)?.trim();
    if (!raw) {
      return null;
    }

    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      this.logger.warn(`${key} is not a valid URL`);
      return null;
    }

    if (parsed.protocol !== 'https:') {
      this.logger.warn(`${key} is not an https URL`);
      return null;
    }

    if (parsed.username || parsed.password) {
      this.logger.warn(`${key} must not contain embedded credentials`);
      return null;
    }

    return raw;
  }
}
