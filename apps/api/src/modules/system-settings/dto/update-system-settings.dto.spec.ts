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
    expect(await errorsFor({ allowedCountries: null })).toContain('allowedCountries');
  });

  it('rejects an explicit null regionGatingEnabled (400, not a Prisma 500)', async () => {
    expect(await errorsFor({ regionGatingEnabled: null })).toContain('regionGatingEnabled');
  });

  it('still accepts omitted region-gating fields (optional)', async () => {
    expect(await errorsFor({})).toEqual([]);
  });

  it('still accepts a valid allow-list + boolean', async () => {
    expect(
      await errorsFor({ allowedCountries: ['NG', 'US'], regionGatingEnabled: true }),
    ).toEqual([]);
  });

  it('still rejects a non-ISO-2 country code', async () => {
    expect(await errorsFor({ allowedCountries: ['ng'] })).toContain('allowedCountries');
  });
});
