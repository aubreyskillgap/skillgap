import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_REGION_GATED_KEY } from '../decorators/region-gated.decorator';
import { SystemSettingsService } from '../../modules/system-settings/system-settings.service';
import { normalizeCountryToIso } from '../utils/country';

/** The authenticated request slice this guard reads (populated by JwtAuthGuard). */
interface RegionGatedRequest {
  user?: { country?: string; roles?: string[] };
}

/**
 * Phase 7 / D-01..D-11 — server-enforced region allow-list gate.
 *
 * Opt-in: only handlers carrying `@RegionGated()` are evaluated (D-05); an
 * undecorated route is never blocked. The sole region signal is the DB
 * `User.country` attached to `req.user.country` by `JwtAuthGuard` (D-01) — no
 * client header, query, or GeoIP value is read.
 *
 * Registered as an `APP_GUARD` AFTER `PermissionsGuard` and BEFORE
 * `ThrottlerGuard` (see `app.module.ts`) so role/permission context exists and
 * denials short-circuit before throttling.
 */
@Injectable()
export class RegionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly settings: SystemSettingsService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const gated = this.reflector.getAllAndOverride<boolean>(
      IS_REGION_GATED_KEY,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (!gated) return true; // opt-in (D-05)

    const req = ctx.switchToHttp().getRequest<RegionGatedRequest>();

    // Admins and super admins bypass the gate (D-06), mirroring MaintenanceInterceptor.
    const roles: string[] = req.user?.roles ?? [];
    if (roles.includes('admin') || roles.includes('super admin')) return true;

    const settings = await this.settings.getSettings();
    // WR-03: `getSettings()` is backed by a 60 s PER-PROCESS cache, so a toggle
    // edit on another instance (or a direct DB write) can take up to 60 s to be
    // observed here. See the KNOWN LIMITATION note on
    // SystemSettingsService.CACHE_TTL_MS before relying on this gate for
    // fleet-wide immediate enforcement.

    // Fail-open (D-08): gating disabled -> allow.
    if (!settings.regionGatingEnabled) return true;

    const allowed = (settings.allowedCountries ?? []).map((c) =>
      c.toUpperCase(),
    );

    // Fail-open (D-08): enabled but empty allow-list -> allow-all.
    if (allowed.length === 0) return true;

    // An unresolvable/blank country normalizes to `null`, which is never in the
    // allow-list, so it is DENIED (never treated as allow). D-13: the current
    // allow-list is re-read on every request with no per-user override.
    if (allowed.includes(normalizeCountryToIso(req.user?.country) ?? ''))
      return true;

    throw new ForbiddenException({
      statusCode: 403,
      error: 'Forbidden',
      message:
        'Skillgap is not available in your region. Money movement is disabled.',
      code: 'REGION_NOT_ALLOWED', // D-11
    });
  }
}
