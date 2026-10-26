import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateSystemSettingsDto } from './update-system-settings.dto';

/**
 * Phase 7 / WR-05 — DB-free DTO boundary coverage.
 *
 * The region-gating fields use `@ValidateIf((_o, value) => value !== undefined)`
 * rather than `@IsOptional()`. `@IsOptional()` treats `null` as absent, so a
 * hostile client posting `{"allowedCountries": null}` /
 * `{"regionGatingEnabled": null}` slipped past the DTO and then 500'd at the
 * Prisma layer (non-nullable columns). These cases pin the corrected contract:
 * an omitted field stays optional, an explicit `null` is a 400.
 */
async function errorsFor(input: Record<string, unknown>): Promise<string[]> {
  const dto = plainToInstance(UpdateSystemSettingsDto, input);
  const errs = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errs.map((e) => e.property);
}

describe('UpdateSystemSettingsDto region-gating fields (WR-05)', () => {
  it('rejects an explicit null allowedCountries (400, not a Prisma 500)', async () => {
    expect(await errorsFor({ allowedCountries: null })).toContain(
      'allowedCountries',
    );
  });

  it('rejects an explicit null regionGatingEnabled (400, not a Prisma 500)', async () => {
    expect(await errorsFor({ regionGatingEnabled: null })).toContain(
      'regionGatingEnabled',
    );
  });

  it('still accepts omitted region-gating fields (optional)', async () => {
    expect(await errorsFor({})).toEqual([]);
  });

  it('still accepts a valid allow-list + boolean', async () => {
    expect(
      await errorsFor({
        allowedCountries: ['NG', 'US'],
        regionGatingEnabled: true,
      }),
    ).toEqual([]);
  });

  it('still rejects a non-ISO-2 country code', async () => {
    expect(await errorsFor({ allowedCountries: ['ng'] })).toContain(
      'allowedCountries',
    );
  });
});

/**
 * Quick task 261026-k07 — mobile release policy fields.
 *
 * The admin form posts all four fields on every save, so each must be whitelisted
 * (otherwise the global `forbidNonWhitelisted` pipe 400s a legitimate save), and
 * each must be format-validated because the API is the trust boundary for values
 * later interpolated into `href` / `window.open`.
 */
describe('UpdateSystemSettingsDto app release fields (261026-k07)', () => {
  it.each(['1', '1.2', '1.2.3', '1.2.3.4', 'v1.2.3', '1.2.3-beta.1'])(
    'accepts the valid version %s',
    async (value) => {
      expect(await errorsFor({ appLatestVersion: value })).toEqual([]);
    },
  );

  it.each(['1.2.x', 'latest', '1.2.3-', 'release-1'])(
    'rejects the invalid version %s',
    async (value) => {
      expect(await errorsFor({ appLatestVersion: value })).toContain(
        'appLatestVersion',
      );
    },
  );

  it('accepts empty strings for all four fields (clearing restores env fallback)', async () => {
    expect(
      await errorsFor({
        appLatestVersion: '',
        appMinimumVersion: '',
        appIosUpdateUrl: '',
        appAndroidUpdateUrl: '',
      }),
    ).toEqual([]);
  });

  it.each(['1.2.3', '1.0.3'])(
    'accepts minimum %s equal to or below latest 1.0.3',
    async (min) => {
      // 1.2.3 > 1.0.3 would be rejected; keep an explicit below/equal pair.
      if (min === '1.2.3') {
        expect(
          await errorsFor({
            appLatestVersion: '2.0.0',
            appMinimumVersion: min,
          }),
        ).toEqual([]);
        return;
      }
      expect(
        await errorsFor({ appLatestVersion: '1.0.3', appMinimumVersion: min }),
      ).toEqual([]);
    },
  );

  it('accepts a partial payload with only one version field', async () => {
    expect(await errorsFor({ appMinimumVersion: '9.9.9' })).toEqual([]);
    expect(await errorsFor({ appLatestVersion: '0.0.1' })).toEqual([]);
  });

  it('rejects minimum greater than latest when both are present', async () => {
    expect(
      await errorsFor({
        appLatestVersion: '1.0.3',
        appMinimumVersion: '2.0.0',
      }),
    ).toContain('appMinimumVersion');
  });

  it('compares versions numerically (1.10.0 > 1.9.0 passes as latest)', async () => {
    expect(
      await errorsFor({
        appLatestVersion: '1.10.0',
        appMinimumVersion: '1.9.0',
      }),
    ).toEqual([]);
  });

  it('treats 1.2 and 1.2.0 as equal', async () => {
    expect(
      await errorsFor({
        appLatestVersion: '1.2.0',
        appMinimumVersion: '1.2',
      }),
    ).toEqual([]);
  });

  it('accepts valid https URLs', async () => {
    expect(
      await errorsFor({
        appIosUpdateUrl:
          'https://apps.apple.com/ng/app/skillgap-app/id6760603637',
        appAndroidUpdateUrl: 'https://skillgap.co/downloads/app-v1.0.4.apk',
      }),
    ).toEqual([]);
  });

  it('rejects a non-https URL', async () => {
    expect(
      await errorsFor({
        appAndroidUpdateUrl: 'http://skillgap.co/downloads/app.apk',
      }),
    ).toContain('appAndroidUpdateUrl');
  });

  it('rejects a credential-bearing URL', async () => {
    expect(
      await errorsFor({
        appAndroidUpdateUrl: 'https://user:pass@skillgap.co/downloads/app.apk',
      }),
    ).toContain('appAndroidUpdateUrl');
  });

  it('still rejects unknown fields (forbidNonWhitelisted unchanged)', async () => {
    expect(await errorsFor({ totallyUnknownField: 'x' })).toContain(
      'totallyUnknownField',
    );
  });
});
