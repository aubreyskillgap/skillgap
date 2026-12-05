import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';
import {
  compareAppVersions,
  parseAppUrl,
  parseAppVersion,
} from 'src/common/utils/app-version';

/**
 * Quick task 261026-k07 — DTO-boundary guards for the mobile release policy.
 *
 * These are the *fast-feedback* layer only:
 * - `IsAppVersionRangeValid` sees one PUT payload (both fields present).
 * - `IsAppReleaseUrl` re-parses the URL so an `https://user:pass@host` value is
 *   rejected even if `@IsUrl` would accept it (research A1).
 *
 * The authoritative min<=latest check runs in `SystemSettingsService` against
 * the merged DB + env effective policy, which also covers partial PUTs.
 */

/** Rejects `minimum > latest` when both values are non-empty valid versions. */
export function IsAppVersionRangeValid(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isAppVersionRangeValid',
      target: object.constructor,
      propertyName,
      options: {
        message:
          'appMinimumVersion must be less than or equal to appLatestVersion',
        ...validationOptions,
      },
      validator: {
        validate(_value: unknown, args: ValidationArguments): boolean {
          const dto = args.object as {
            appLatestVersion?: unknown;
            appMinimumVersion?: unknown;
          };
          const minimum = parseAppVersion(dto.appMinimumVersion);
          const latest = parseAppVersion(dto.appLatestVersion);

          // Only decide when both sides are present and valid; the field-level
          // validators reject malformed values, and a partial PUT is validated
          // against the merged policy in the service.
          if (!minimum || !latest) {
            return true;
          }

          return compareAppVersions(minimum, latest) <= 0;
        },
      },
    });
  };
}

/** Accepts only absolute `https:` URLs without embedded credentials. */
export function IsAppReleaseUrl(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isAppReleaseUrl',
      target: object.constructor,
      propertyName,
      options: {
        message: 'must be an absolute https URL without embedded credentials',
        ...validationOptions,
      },
      validator: {
        validate(value: unknown): boolean {
          if (value === undefined || value === null) {
            return true;
          }
          return parseAppUrl(value) !== null;
        },
      },
    });
  };
}
