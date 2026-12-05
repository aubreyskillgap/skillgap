'use client';

import { TokenPair } from '@/types/auth';

const ACCESS_TOKEN_KEY = 'skillgap_access_token';
const REFRESH_TOKEN_KEY = 'skillgap_refresh_token';

type AuthChangeListener = (isAuthenticated: boolean) => void;
const listeners: Set<AuthChangeListener> = new Set();

/**
 * Set a cookie (client-side)
 */
function setCookie(name: string, value: string, days = 7) {
    if (typeof document === 'undefined') return;

    const expires = new Date();
    expires.setTime(expires.getTime() + days * 24 * 60 * 60 * 1000);

    // Only mark the cookie Secure when the page is actually served over HTTPS.
    // `process.env.NODE_ENV` is inlined as "production" at build time by Next.js,
    // so it says nothing about the runtime origin (staging is served over plain
    // HTTP). Browsers silently drop Secure cookies on insecure origins, which
    // made the middleware see no token and bounce /dashboard back to login.
    const secure = window.location.protocol === 'https:' ? ';Secure' : '';

    document.cookie = `${name}=${value};expires=${expires.toUTCString()};path=/;SameSite=Strict${secure}`;
}

/**
 * Delete a cookie (client-side)
 */
function deleteCookie(name: string) {
    if (typeof document === 'undefined') return;

    document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 UTC;path=/;`;
}

/**
 * Token storage using localStorage and cookies for middleware accessibility
 */
export class TokenStorage {
    private static notifyListeners(): void {
        const isAuth = this.isAuthenticated();
        listeners.forEach((listener) => {
            listener(isAuth);
        });
    }

    /**
     * Subscribe to authentication status changes
     */
    static subscribe(listener: AuthChangeListener): () => void {
        listeners.add(listener);
        return () => listeners.delete(listener);
    }

    /**
     * Store authentication tokens
     */
    static setTokens(accessToken: string, refreshToken: string): void {
        if (typeof window === 'undefined') return;

        try {
            // Store in localStorage
            localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
            localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);

            // Also store in cookies for middleware access
            setCookie(ACCESS_TOKEN_KEY, accessToken, 7);
            setCookie(REFRESH_TOKEN_KEY, refreshToken, 7);

            this.notifyListeners();
        } catch (error) {
            console.error('Failed to store tokens:', error);
        }
    }

    /**
     * Get access token
     */
    static getAccessToken(): string | null {
        if (typeof window === 'undefined') return null;

        try {
            return localStorage.getItem(ACCESS_TOKEN_KEY);
        } catch (error) {
            console.error('Failed to get access token:', error);
            return null;
        }
    }

    /**
     * Get refresh token
     */
    static getRefreshToken(): string | null {
        if (typeof window === 'undefined') return null;

        try {
            return localStorage.getItem(REFRESH_TOKEN_KEY);
        } catch (error) {
            console.error('Failed to get refresh token:', error);
            return null;
        }
    }

    /**
     * Get both tokens
     */
    static getTokens(): TokenPair | null {
        const accessToken = this.getAccessToken();
        const refreshToken = this.getRefreshToken();

        if (!accessToken || !refreshToken) return null;

        return { accessToken, refreshToken };
    }

    /**
     * Clear all tokens
     */
    static clearTokens(): void {
        if (typeof window === 'undefined') return;

        try {
            localStorage.removeItem(ACCESS_TOKEN_KEY);
            localStorage.removeItem(REFRESH_TOKEN_KEY);

            // Also clear cookies
            deleteCookie(ACCESS_TOKEN_KEY);
            deleteCookie(REFRESH_TOKEN_KEY);

            this.notifyListeners();
        } catch (error) {
            console.error('Failed to clear tokens:', error);
        }
    }

    /**
     * Check if user is authenticated (has valid tokens)
     */
    static isAuthenticated(): boolean {
        return !!(this.getAccessToken() && this.getRefreshToken());
    }
}
