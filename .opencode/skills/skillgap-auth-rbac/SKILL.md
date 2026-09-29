---
name: skillgap-auth-rbac
description: Use when working on authentication, JWT tokens, guards, roles, permissions, socket authentication, CORS, or token storage in Skillgap (apps/api auth module, apps/website auth, apps/mobile session). Covers guard order, decorators, permission strings, and the known disabled-security controls.
---

# Skillgap — auth, guards & RBAC

Primary files:
- API: `apps/api/src/modules/auth/` (controller, service, `strategies/`, `guards/`, `dto/`)
- API socket: `apps/api/src/modules/events/events.gateway.ts`, `apps/api/src/modules/events/guards/ws-jwt.guard.ts`
- Web: `apps/website/src/lib/auth/token-storage.ts`, `apps/website/src/middleware.ts`, `apps/website/src/app/(main)/dashboard/layout.tsx`
- Mobile: `apps/mobile/services/authSession.ts`, `apps/mobile/services/sessionStore.ts`

## How authorization works

Global guards registered as `APP_GUARD` in `apps/api/src/app.module.ts`, evaluated in order:

```
JwtAuthGuard → RolesGuard → PermissionsGuard → ThrottlerGuard
```

Routes are protected by default. Opt out explicitly:
- `@Public()` — exempt from `JwtAuthGuard` (only for genuinely public routes, e.g. register/login).
- `@Permissions('manage categories')` — permission-string gate.
- `@Roles(...)` — role gate.
- `@MaintenanceExempt()` — bypass maintenance interceptor.

`@Public()` routes typically also need `@MaintenanceExempt()` (see `apps/api/src/modules/auth/auth.controller.ts`).

## Rules

1. **Never add a JWT fallback secret.** Current code has `|| 'at-secret'` / `|| 'rt-secret'` fallbacks and a WS verification fallback — all defects. Read secrets from env and fail fast at bootstrap if unset. Do not copy the fallback pattern.
2. **Never leave a route ungated.** A controller with no `@Public()` inherits `JwtAuthGuard`; verify the intended `@Permissions`/`@Roles` is actually present and not commented out (the dashboard summary decorator is currently commented out — a known vulnerability).
3. **Type the request, don't use `any`.** Replace `@Req() req: any` with a typed authenticated request exposing `req.user.sub`, `req.user.role`.
4. **Authorize socket room joins.** Joining `contest:<id>` / `dispute:<id>` must verify the socket user is a participant/referee/host. `events.gateway.ts` ~132–144 currently does not.
5. **CORS is an allow-list, not `origin: true`.** `apps/api/src/main.ts` ~14–17 and `events.gateway.ts` ~21 reflect any origin with credentials — restrict to configured origins.
6. **Scope data to the caller.** Payments endpoints (`payments.controller.ts` ~45–53, `payments.service.ts` ~167–180) must check ownership and gate gateway-admin operations behind a permission.

## Token handling

- Access + refresh JWTs issued by `AuthService`; validated by `JwtStrategy` / `RefreshTokenStrategy` (`apps/api/src/modules/auth/strategies/`).
- Passwords hashed with `argon2`.
- Refresh flow stores session rows in `UserSession` (hashed token). Note: refresh iterates all sessions with `argon.verify` — O(sessions). Store a lookup selector/hash and index `userId` when touching this.
- On password reset, revoke all `UserSession` rows (currently not done).

**Storage:**
- Web currently writes tokens to `localStorage` **and** a non-`HttpOnly` JS cookie (`token-storage.ts` ~55–71) — XSS-exposed. Prefer `HttpOnly`/`Secure`/`SameSite` cookies or in-memory access tokens.
- Mobile persists the refresh token in plaintext `AsyncStorage` (`sessionStore.ts`) — migrate to `expo-secure-store`.

## Known disabled/weak controls — do not treat as intentional

- Admin PIN verification commented out: `apps/api/src/modules/auth/auth.service.ts` ~225–235.
- Dashboard `@Permissions('view dashboard')` commented out: `apps/api/src/modules/dashboard/dashboard.controller.ts` ~10–19.
- No per-account login lockout (only a global throttler).
- Password-reset OTPs live in an in-process `Map`, unthrottled, enumeration-friendly: `apps/api/src/modules/auth/password-recovery/password-recovery.service.ts`.
- Stored gateway credentials encrypted with a key derived from `DATABASE_URL` (AES-256-CBC, unauthenticated): `apps/api/src/modules/system-settings/system-settings.service.ts` ~17–46.

## Checklist

- [ ] No JWT fallback secret introduced
- [ ] Route has the correct `@Permissions`/`@Roles` (or deliberately `@Public()`)
- [ ] Request typed, no `@Req() req: any`
- [ ] Socket room join authorized
- [ ] Data scoped to the authenticated user; admin ops permission-gated
- [ ] No tokens/secrets logged; secrets read from env
- [ ] Password/session changes revoke stale sessions
