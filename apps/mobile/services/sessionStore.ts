import AsyncStorage from "@react-native-async-storage/async-storage";
import { API } from "./api";
import { Logger } from "./logger";
import { Router } from "./router";
import { regionStore } from "./regionStore";

const TOKENS_KEY = "skill_gap_tokens_key";
const DEVICE_PUSH_TOKEN_KEY = "skill_gap_device_push_token";

interface ITokens {
  AccessToken: string | null;
  RefreshToken: string | null;
}

const tokens: ITokens = {
  AccessToken: null,
  RefreshToken: null,
};

let isLoggingOut = false;

export class SessionStore {
  static isAuthenticated = (): boolean => {
    return tokens.AccessToken !== null;
  };

  static accessToken = () => tokens.AccessToken;
  static refreshToken = () => tokens.RefreshToken;
  
  static loadState = async () => {
    try {
      const value = await AsyncStorage.getItem(TOKENS_KEY);
      if (!value) {
        // Logger.info(TOKENS_KEY, "not found");
        return;
      }

      const storedTokens = JSON.parse(value);
      if (
        !storedTokens ||
        !storedTokens.AccessToken ||
        !storedTokens.RefreshToken
      ) {
        Logger.info("failed to parse storedTokens", storedTokens);
        return;
      }

      tokens.AccessToken = storedTokens.AccessToken;
      tokens.RefreshToken = storedTokens.RefreshToken;
    } catch (e) {
      Logger.error(e);
    }
  };

  static setTokens = async (accessToken: string, refreshToken: string) => {
    tokens.AccessToken = accessToken;
    tokens.RefreshToken = refreshToken;
    try {
      await AsyncStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
    } catch (e) {
      Logger.error("Failed to save tokens", e);
    }
  };

  static clearTokens = async () => {
    tokens.AccessToken = null;
    tokens.RefreshToken = null;
    try {
      await AsyncStorage.removeItem(TOKENS_KEY);
    } catch (e) {
      Logger.error("Failed to remove tokens", e);
    }
  };

  static setDevicePushToken = async (token: string) => {
    try {
      await AsyncStorage.setItem(DEVICE_PUSH_TOKEN_KEY, token);
    } catch (e) {
      Logger.error("Failed to persist device push token", e);
    }
  };

  static getDevicePushToken = async (): Promise<string | null> => {
    try {
      return await AsyncStorage.getItem(DEVICE_PUSH_TOKEN_KEY);
    } catch (e) {
      Logger.error("Failed to read device push token", e);
      return null;
    }
  };

  static clearDevicePushToken = async () => {
    try {
      await AsyncStorage.removeItem(DEVICE_PUSH_TOKEN_KEY);
    } catch (e) {
      Logger.error("Failed to clear device push token", e);
    }
  };

  static logout = async (options?: { skipServerLogout?: boolean }) => {
    if (isLoggingOut) return;
    isLoggingOut = true;

    try {
      try {
        // 1. Explicitly disconnect socket while still authenticated
        const { disconnectSocket } = require("../hooks/SocketProvider");
        disconnectSocket();
      } catch (e) {
        Logger.error("Failed to disconnect socket during logout", e);
      }

      const shouldCallServer = !options?.skipServerLogout && SessionStore.isAuthenticated();
      
      if (shouldCallServer) {
        try {
          // 2. Notify server to clean up session and presence
          await API.POST("/auth/logout");
        } catch (e: any) {
          // If already unauthorized, we don't need to log this as an error
          if (e.message !== "Unauthorized") {
             Logger.error("Server-side logout failed", e);
          }
        }
      }

      try {
        // 3. Clear React Query cache to prevent stale data for next user
        const { queryClient } = require("./queryClient");
        queryClient.clear();
      } catch (e) {
        Logger.error("Failed to clear query cache during logout", e);
      }

      try {
        // 4. Clear reactive user store
        const { useSessionStore } = require("./user");
        useSessionStore.getState().setUser(null);
      } catch (e) {
        Logger.error("Failed to clear user store during logout", e);
      }

      try {
        // 4b. Reset the sticky region-block flag (D-12). Without this it is never
        // cleared, so a different, allow-listed account signing in on the same
        // device stays behind the full-screen block until an app restart (IN-03).
        regionStore.setRegionBlocked(false);
      } catch (e) {
        Logger.error("Failed to clear region block during logout", e);
      }

      // 5. Remove this device's push token (D-20) before clearing local state.
      //    Logout must still succeed if the removal call fails.
      try {
        const devicePushToken = await SessionStore.getDevicePushToken();
        if (devicePushToken) {
          const { User } = require("./user");
          await User.removePushToken(devicePushToken);
        }
      } catch (e) {
        Logger.error("Failed to remove device push token during logout", e);
      }
      await SessionStore.clearDevicePushToken();

      // 6. Clear local tokens and state
      await SessionStore.clearTokens();
      
      Logger.info("User logged out, redirecting to login");
      Router.push("/(tabs)/auth/login");
    } finally {
      isLoggingOut = false;
    }
  };
}
