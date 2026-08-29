"use client";

import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { PreferencesStoreProvider } from "@/stores/preferences/preferences-provider";
import { QueryProvider } from "@/providers/query-provider";
import { AuthProvider } from "@/contexts/auth-context";
import { SocketProvider } from "@/providers/socket-provider";
import { AuthErrorBoundary } from "@/components/auth/auth-error-boundary";
import { PREFERENCE_DEFAULTS } from "@/lib/preferences/preferences-config";

export function Providers({ children }: { children: ReactNode }) {
  const { theme_mode, theme_preset, content_layout, navbar_style, font } =
    PREFERENCE_DEFAULTS;

  return (
    <QueryProvider>
      <AuthErrorBoundary>
        <AuthProvider>
          <SocketProvider>
            <PreferencesStoreProvider
              themeMode={theme_mode}
              themePreset={theme_preset}
              contentLayout={content_layout}
              navbarStyle={navbar_style}
              font={font}
            >
              {children}
              <Toaster />
            </PreferencesStoreProvider>
          </SocketProvider>
        </AuthProvider>
      </AuthErrorBoundary>
    </QueryProvider>
  );
}