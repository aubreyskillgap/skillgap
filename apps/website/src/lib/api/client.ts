'use client';

import axios, {
    AxiosError,
    AxiosInstance,
    InternalAxiosRequestConfig,
} from 'axios';
import { TokenStorage } from '@/lib/auth/token-storage';
import { API_ENDPOINTS } from './endpoints';

/**
 * Routes that require authentication — must stay in sync with middleware.ts
 */
const PROTECTED_ROUTE_PREFIXES = ['/dashboard'];

/**
 * Returns true only when the current browser path starts with a protected prefix.
 * Falls back to false on the server (SSR) where window is unavailable.
 */
function isOnProtectedRoute(): boolean {
    if (typeof window === 'undefined') return false;
    const { pathname } = window.location;
    return PROTECTED_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Redirect to the login page only when on a protected route.
 * On public pages, tokens are silently cleared to avoid an unwanted redirect.
 */
function redirectToLoginIfProtected(): void {
    if (typeof window === 'undefined') return;
    if (isOnProtectedRoute()) {
        window.location.href = '/auth/login';
    }
}

const API_BASE_URL =
    process.env.NEXT_PUBLIC_API_BASE_URL || 'https://api.skillgap.co/api/v1';

/**
 * Create axios instance with base configuration
 */
export const apiClient: AxiosInstance = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
    timeout: 30000, // 30 seconds
});

/**
 * Flag to prevent multiple simultaneous refresh attempts
 */
let isRefreshing = false;
let failedQueue: Array<{
    resolve: (value?: any) => void;
    reject: (reason?: any) => void;
}> = [];

const processQueue = (error: Error | null, token: string | null = null) => {
    failedQueue.forEach((prom) => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve(token);
        }
    });

    failedQueue = [];
};

/**
 * Request interceptor - Add auth token to requests
 */
apiClient.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {
        const token = TokenStorage.getAccessToken();

        if (token && config.headers) {
            config.headers.Authorization = `Bearer ${token}`;
        }

        // Log requests in development
        if (process.env.NEXT_PUBLIC_DEBUG_AUTH === 'true') {
            console.log(
                `[API Request] ${config.method?.toUpperCase()} ${config.url}`,
            );
        }

        return config;
    },
    (error) => {
        return Promise.reject(error);
    },
);

/**
 * Response interceptor - Handle token refresh on 401
 */
apiClient.interceptors.response.use(
    (response) => {
        // Log successful responses in development
        if (process.env.NEXT_PUBLIC_DEBUG_AUTH === 'true') {
            console.log(
                `[API Response] ${response.config.url}`,
                response.status,
            );
        }
        return response;
    },
    async (error: AxiosError) => {
        const originalRequest = error.config as InternalAxiosRequestConfig & {
            _retry?: boolean;
        };

        // If error is 401 and we haven't retried yet
        if (error.response?.status === 401 && !originalRequest._retry) {
            // Avoid refresh loop for refresh endpoint itself
            if (originalRequest.url === API_ENDPOINTS.AUTH.REFRESH) {
                TokenStorage.clearTokens();
                redirectToLoginIfProtected();
                return Promise.reject(error);
            }

            if (isRefreshing) {
                // Queue this request to retry after refresh completes
                return new Promise((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                })
                    .then((token) => {
                        if (originalRequest.headers) {
                            originalRequest.headers.Authorization = `Bearer ${token}`;
                        }
                        return apiClient(originalRequest);
                    })
                    .catch((err) => {
                        return Promise.reject(err);
                    });
            }

            originalRequest._retry = true;
            isRefreshing = true;

            const refreshToken = TokenStorage.getRefreshToken();

            if (!refreshToken) {
                TokenStorage.clearTokens();
                redirectToLoginIfProtected();
                return Promise.reject(error);
            }

            try {
                // Attempt to refresh the token using a separate axios instance
                // to avoid the interceptor loop
                const response = await axios.post(
                    `${API_BASE_URL}${API_ENDPOINTS.AUTH.REFRESH}`,
                    {},
                    {
                        headers: {
                            Authorization: `Bearer ${refreshToken}`,
                        },
                    },
                );

                const { access_token, refresh_token } = response.data.data;

                if (process.env.NEXT_PUBLIC_DEBUG_AUTH === 'true') {
                    console.log('[Auth] Tokens refreshed successfully');
                }

                TokenStorage.setTokens(access_token, refresh_token);

                // Update the failed request with new token
                if (originalRequest.headers) {
                    originalRequest.headers.Authorization = `Bearer ${access_token}`;
                }

                processQueue(null, access_token);

                return apiClient(originalRequest);
            } catch (refreshError) {
                processQueue(refreshError as Error, null);
                TokenStorage.clearTokens();
                redirectToLoginIfProtected();
                return Promise.reject(refreshError);
            } finally {
                isRefreshing = false;
            }
        }

        // Handle 403 Forbidden - specifically for suspended or removed accounts
        if (error.response?.status === 403) {
            const message = (error.response?.data as any)?.message;
            const isSuspended = message === 'Your account has been suspended. Please contact support.';
            const isRemoved = message === 'Your account has been removed or does not exist.';

            if (isSuspended || isRemoved) {
                TokenStorage.clearTokens();
                if (typeof window !== 'undefined') {
                    const reason = isSuspended ? 'suspended' : 'removed';
                    window.location.replace(`/auth/login?error=${reason}`);
                }
                return Promise.reject(error);
            }
        }

        return Promise.reject(error);
    },
);

export default apiClient;
