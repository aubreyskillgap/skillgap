---
name: skillgap-mobile-screen
description: Use when adding a screen, component, service, or API call to the Skillgap Expo / React Native app (apps/mobile). Covers Expo Router file-based routes, the central services/api.ts class, sessionStore, socket hooks, NativeWind styling, and the misspelled utitlity/ directory to avoid.
---

# Skillgap — Expo / React Native screen recipe

App: `apps/mobile` (Expo ~54, Expo Router ~6, React Native 0.81, NativeWind, TanStack Query, Zustand).

## Never do

- Do **not** copy the misspelled `apps/mobile/utitlity/` directory name (should be `utility`) for new folders.
- Do **not** create a new HTTP layer. Use the central `API` class in `apps/mobile/services/api.ts`.
- Do **not** read/write tokens ad hoc. Use `sessionStore` / `authSession`.
- Do **not** resurrect `apps/mobile/config.ts` (dead Azure B2C auth config; the real auth is custom JWT).

## Screens & routing (Expo Router)

```
apps/mobile/app/
  _layout.tsx            # root stack, session bootstrap, push registration, maintenance gate
  index.tsx              # entry / redirect
  (tabs)/
    auth/                # unauthenticated group
    mainApp/             # authenticated group
    contest/
    wallet/
  components/            # shared components
```

- Screens are files under `app/`; a new tab/section goes under the relevant `(tabs)` group.
- The root layout owns session bootstrap, push notifications, the maintenance screen, and toaster. Don't duplicate that logic in screens.
- Hook/provider files use PascalCase (`useSocket.ts`, `SocketProvider.tsx`, `useAppContext.tsx`); service files use camelCase (`sessionStore.ts`, `queryClient.ts`).

## API access

```ts
import { API } from '@/services/api';

const data = await API.get<Contest[]>('/contests');
// API.post / API.patch / API.delete also available
```

`services/api.ts` is a static class wrapping `fetch` with:
- Base URL from `EXPO_PUBLIC_BASE_API_URL`
- Auth header injection from the session
- Retry + `ApiErrorCodes` classification

Add new domain methods to the relevant service (`services/contest.ts`, `services/user.ts`) rather than inlining fetches in components.

## State & data

- Server state: TanStack Query via `services/queryClient.ts`.
- Session/auth: `services/sessionStore.ts` (`SessionStore`), `services/authSession.ts`. **Refresh token is currently stored in plaintext `AsyncStorage` — a known issue; use `expo-secure-store` when touching this.**
- Other Zustand stores: `maintenanceStore.ts`, `profileModalStore.ts`.
- Realtime: `hooks/useSocket.ts` + `hooks/SocketProvider.tsx` (listen and invalidate queries).

## Styling

- NativeWind + Tailwind 3.4 (pinned by a pnpm override). Use `className` on RN primitives.
- Follow existing component patterns in `apps/mobile/components/`.
- Icons: prefer `react-native-heroicons` / `@expo/vector-icons`. Avoid the abandoned `heroicons-react`.

## Keyboard handling (Android edge-to-edge)

Android runs edge-to-edge (`app.json` → `android.edgeToEdgeEnabled: true`), so the OS no longer shrinks the window for the IME and `adjustResize` is inert. Any screen with a bottom-anchored input must set `behavior` on `KeyboardAvoidingView` for Android too — `behavior={Platform.OS === "ios" ? "padding" : undefined}` leaves the input hidden behind the keyboard. Use `behavior="padding"` on both platforms and keep the KAV at the screen root; add `keyboardVerticalOffset` only when the KAV starts below the screen top (e.g. under a stack header).

## Utilities

- Logging: `services/logger.ts` — do not use raw `console.log`.
- Toasts: `services/toast.ts`.
- Validation: `services/formValidation.ts`.
- `utitlity/` contains `currency.ts`, `image.ts`, `string.ts` — import from there if needed, but name any new folder `utility`.

## Env

- `EXPO_PUBLIC_BASE_API_URL`, `EXPO_PUBLIC_PAYSTACK_CALLBACK_URL` (see `services/api.ts`, `hooks/useSocket.ts`).
- Do not commit `.env` values.

## Checklist

- [ ] Screen placed under the correct `(tabs)` group
- [ ] Network calls go through `services/api.ts` / domain service
- [ ] Session via `sessionStore`; no new ad-hoc token storage
- [ ] TanStack Query for server state; socket handlers invalidate queries
- [ ] NativeWind `className` styling matching existing components
- [ ] Bottom-anchored inputs use `KeyboardAvoidingView` with `behavior` set on Android (edge-to-edge)
- [ ] No new folder named `utitlity`
- [ ] `pnpm --filter @skillgap/mobile lint` passes
