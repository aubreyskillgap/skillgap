"use client";

import { createContext, useCallback, useEffect, useState, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { TokenStorage } from "@/lib/auth/token-storage";
import { UserStorage } from "@/lib/auth/user-storage";
import { useCurrentUser } from "@/hooks/api/queries/use-current-user";
import { AuthContextState, LoginCredentials } from "@/types/auth";
import { queryKeys } from "@/hooks/api/keys";
import apiClient from "@/lib/api/client";
import { API_ENDPOINTS } from "@/lib/api/endpoints";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export const AuthContext = createContext<AuthContextState | null>(null);

const LOGIN_COOLDOWN_MS = 1000; // 1 second between attempts

/**
 * Helper to check if a user has administrative access
 */
export const checkAdminAccess = (user: any): boolean => {
  if (!user) return false;
  const roles = user.roles || [];
  return Array.isArray(roles) && roles.length > 0 && roles.some((role: any) => {
    const roleName = typeof role === "string" ? role : role?.name || role?.role?.name;
    return roleName !== "user";
  });
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [isInitialized, setIsInitialized] = useState(false);
  const lastLoginAttempt = useRef<number>(0);

  const { data: user, isLoading: isUserLoading, refetch } = useCurrentUser();

  const isAuthenticated = TokenStorage.isAuthenticated() && !!user;
  const isLoading = !isInitialized || isUserLoading;

  const logout = useCallback(async () => {
    try {
      await apiClient.post(API_ENDPOINTS.AUTH.LOGOUT);
    } catch (error) {
      // Even if API call fails, clear local tokens
      console.error("Logout API call failed:", error);
    } finally {
      // Clear tokens
      TokenStorage.clearTokens();
      UserStorage.clearUser();

      // Clear all cached data
      queryClient.clear();

      toast.success("Logged Out", {
        description: "You have been successfully logged out.",
      });

      // Redirect to login
      router.push("/auth/login");
    }
  }, [queryClient, router]);

  const login = useCallback(
    async (credentials: LoginCredentials) => {
      // Rate limiting check
      const now = Date.now();
      if (now - lastLoginAttempt.current < LOGIN_COOLDOWN_MS) {
        toast.error("Too Many Attempts", {
          description: "Please wait a moment before trying again.",
        });
        return;
      }
      lastLoginAttempt.current = now;

      try {
        const response = await apiClient.post(API_ENDPOINTS.AUTH.LOGIN, {
          ...credentials,
          source: "dashboard",
        });

        const apiResponse = response.data;
        const authData = apiResponse.data;

        const { access_token, refresh_token, user: userData } = authData;

        // Store tokens
        TokenStorage.setTokens(access_token, refresh_token);

        // Cache user data
        queryClient.setQueryData(queryKeys.auth.currentUser, userData);

        // Invalidate related queries
        queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });

        toast.success("Login Successful", {
          description: `Welcome back, ${userData.firstname}!`,
        });

        // Redirect to dashboard
        router.push("/dashboard");
      } catch (error: any) {
        const message = error.response?.data?.message || "Login failed. Please try again.";
        toast.error("Login Failed", {
          description: message,
        });
        throw error;
      }
    },
    [queryClient, router]
  );

  // Initialize auth state on mount
  useEffect(() => {
    const initAuth = async () => {
      if (TokenStorage.isAuthenticated()) {
        try {
          const { data: userData } = await refetch();
          
          if (userData?.status === 'blocked') {
            toast.error("Account Suspended", {
              description: "Your account has been suspended. Please contact support.",
            });
            logout();
            return;
          }

          // If on a dashboard route, check for admin access
          if (userData && window.location.pathname.startsWith('/dashboard')) {
            if (!checkAdminAccess(userData)) {
              router.push('/unauthorized');
            }
          }
        } catch (error) {
          // If token is invalid, clear it
          TokenStorage.clearTokens();
        }
      }
      setIsInitialized(true);
    };

    initAuth();
  }, [refetch, router, logout]);

  // Monitor user status for immediate logout if suspended or removed
  useEffect(() => {
    if (user?.status === 'blocked' || user?.deletedAt) {
      logout();
    }
  }, [user?.status, user?.deletedAt, logout]);

  // Sync user data to persistent storage
  useEffect(() => {
    if (user) {
      UserStorage.setUser(user);
    }
  }, [user]);

  // Subscribe to token changes
  useEffect(() => {
    const unsubscribe = TokenStorage.subscribe((isAuth) => {
      if (!isAuth) {
        // Tokens cleared, but we might still have user in cache
        queryClient.setQueryData(queryKeys.auth.currentUser, null);
        UserStorage.clearUser();
      } else {
        // Tokens set, refresh user data
        refetch();
      }
    });
    return unsubscribe;
  }, [queryClient, refetch]);


  const refreshUser = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const setAuthData = useCallback((authData: any) => {
    const { access_token, refresh_token, user: userData } = authData;

    // Store tokens
    TokenStorage.setTokens(access_token, refresh_token);

    // Cache user data
    queryClient.setQueryData(queryKeys.auth.currentUser, userData);

    // Invalidate related queries
    queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
  }, [queryClient]);

  const value: AuthContextState = {
    user: user || null,
    isAuthenticated,
    isLoading,
    login,
    logout,
    setAuthData,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
