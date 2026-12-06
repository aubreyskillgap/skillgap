import { SessionStore } from "./sessionStore";
import { Logger } from "./logger";
import { maintenanceStore } from "./maintenanceStore";
import { regionStore } from "./regionStore";
import { router } from "expo-router";

// Use EXPO_PUBLIC_BASE_API_URL if set, otherwise fall back to config.ts API value
const ApiBaseUrl = process.env.EXPO_PUBLIC_BASE_API_URL || 'https://api.skillgap.co/api/v1';

export class ApiErrorCodes {
  static ServerError = "server_error";
  static UnAuthorized = "unauthorized";
  static BadPayload = "bad_payload";
  static ValidationError = "validation_error";
  static RecordNotFound = "record_not_found";
  static NotAllowed = "not_allowed";
  static RetryRequest = "retry_request";
}

/**
 * Error thrown by every `API.*` method. Carries the HTTP `status` (when the
 * server responded) and a coarse `code` so callers — notably the chat outbox —
 * can classify 429 vs 5xx vs offline. The `message` is unchanged, so existing
 * `catch`/toast callers are unaffected (additive).
 *
 * A network failure (no server response) has NO `status` — that absence is the
 * offline signal.
 */
export class ApiError extends Error {
  status?: number;
  code?: string;

  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

function codeForStatus(status?: number): string | undefined {
  if (!status) return undefined;
  if (status === 401) return ApiErrorCodes.UnAuthorized;
  if (status === 403) return ApiErrorCodes.NotAllowed;
  if (status === 404) return ApiErrorCodes.RecordNotFound;
  if (status === 429) return ApiErrorCodes.RetryRequest;
  if (status >= 500) return ApiErrorCodes.ServerError;
  if (status >= 400) return ApiErrorCodes.ValidationError;
  return undefined;
}

function apiError(message: string, status?: number): ApiError {
  return new ApiError(message, status, codeForStatus(status));
}

export class API {
  static GET = async (path: string, options?: { trackMaintenance?: boolean }) => {
    const url = ApiBaseUrl + path;
    // The flag is passed as the 5th positional argument; spelling the whole
    // call out keeps every other caller on the default maintenance-tracking
    // path. Only the release-metadata fetch opts out (it must not clear the
    // maintenance gate on a 200).
    return fetchWithRetry(
      url,
      {
        method: "GET",
        headers: {
          Authorization: SessionStore.accessToken() ? "Bearer " + SessionStore.accessToken() : "",
        },
      },
      0,
      500,
      options?.trackMaintenance !== false
    )
      .then(async (response) => {
        if (!response.ok) {
          const text = await response.text();
          let errorData;
          try {
            errorData = JSON.parse(text);
          } catch (e) {
            errorData = { message: text || "Unknown error" };
          }
          if (errorData?.code === "REGION_NOT_ALLOWED") {
            regionStore.setRegionBlocked(true);
          }
          throw apiError(errorData.message || `HTTP ${response.status}`, response.status);
        }
        return await response.json();
      });
  };

  static POST = async (path: string, body?: any) => {
    const url = ApiBaseUrl + path;
    return fetchWithRetry(url, {
      method: "POST",
      headers: {
        Authorization: SessionStore.accessToken() ? "Bearer " + SessionStore.accessToken() : "",
        "content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
    })
      .then(async (response) => {
        const text = await response.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch (e) {
          data = { success: false, message: text || "Invalid JSON response" };
        }

        if (!response.ok) {
          if (data?.code === "REGION_NOT_ALLOWED") {
            regionStore.setRegionBlocked(true);
          }
          throw apiError(data.message || `HTTP ${response.status}`, response.status);
        }
        return data;
      });
  };

  static PATCH = async (path: string, body?: any) => {
    const url = ApiBaseUrl + path;
    return fetchWithRetry(url, {
      method: "PATCH",
      headers: {
        Authorization: SessionStore.accessToken() ? "Bearer " + SessionStore.accessToken() : "",
        "content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
    }).then(async (response) => {
      const text = await response.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        data = { success: false, message: text || "Invalid JSON response" };
      }

      if (!response.ok) {
        if (data?.code === "REGION_NOT_ALLOWED") {
          regionStore.setRegionBlocked(true);
        }
        throw apiError(data.message || `HTTP ${response.status}`, response.status);
      }
      return data;
    });
  };

  static PostFormData = async (path: string, form: FormData) => {
    const url = ApiBaseUrl + path;
    return fetchWithRetry(url, {
      method: "POST",
      headers: {
        Authorization: SessionStore.accessToken() ? "Bearer " + SessionStore.accessToken() : "",
      },
      body: form,
    })
      .then(async (response) => {
        if (!response.ok) {
          const text = await response.text();
          let errorData;
          try {
            errorData = JSON.parse(text);
          } catch (e) {
            errorData = { message: text || "Unknown error" };
          }
          if (errorData?.code === "REGION_NOT_ALLOWED") {
            regionStore.setRegionBlocked(true);
          }
          throw apiError(errorData.message || `HTTP ${response.status}`, response.status);
        }
        return await response.json();
      });
  };

  static PutFormData = async (path: string, form: FormData) => {
    const url = ApiBaseUrl + path;
    return fetchWithRetry(url, {
      method: "PUT",
      headers: {
        Authorization: SessionStore.accessToken() ? "Bearer " + SessionStore.accessToken() : "",
      },
      body: form,
    })
      .then(async (response) => {
        if (!response.ok) {
          const text = await response.text();
          let errorData;
          try {
            errorData = JSON.parse(text);
          } catch (e) {
            errorData = { message: text || "Unknown error" };
          }
          if (errorData?.code === "REGION_NOT_ALLOWED") {
            regionStore.setRegionBlocked(true);
          }
          throw apiError(errorData.message || `HTTP ${response.status}`, response.status);
        }
        return await response.json();
      });
  };

  static PUT = async (path: string, body?: any) => {
    const url = ApiBaseUrl + path;
    return fetchWithRetry(url, {
      method: "PUT",
      headers: {
        Authorization: SessionStore.accessToken() ? "Bearer " + SessionStore.accessToken() : "",
        "content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
    })
      .then(async (response) => {
        const text = await response.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch (e) {
          data = { success: false, message: text || "Invalid JSON response" };
        }

        if (!response.ok) {
          if (data?.code === "REGION_NOT_ALLOWED") {
            regionStore.setRegionBlocked(true);
          }
          throw apiError(data.message || `HTTP ${response.status}`, response.status);
        }
        return data;
      });
  };

  static DELETE = async (path: string, body?: any) => {
    const url = ApiBaseUrl + path;
    return fetchWithRetry(url, {
      method: "DELETE",
      headers: {
        Authorization: SessionStore.accessToken() ? "Bearer " + SessionStore.accessToken() : "",
        ...(body ? { "content-Type": "application/json" } : {}),
      },
      body: body && JSON.stringify(body),
    })
      .then(async (response) => {
        if (!response.ok) {
          const text = await response.text();
          let errorData;
          try {
            errorData = JSON.parse(text);
          } catch (e) {
            errorData = { message: text || "Unknown error" };
          }
          if (errorData?.code === "REGION_NOT_ALLOWED") {
            regionStore.setRegionBlocked(true);
          }
          throw apiError(errorData.message || `HTTP ${response.status}`, response.status);
        }
        return await response.json();
      });
  };
}

let isRefreshing = false;
let failedQueue: any[] = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

async function fetchWithRetry(
  url: string,
  options: RequestInit = {},
  retries: number = 0,
  delayMs: number = 500,
  trackMaintenance: boolean = true
): Promise<Response> {
  let lastError: any;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      if (attempt > 0) {
        Logger.info(`Retry attempt ${attempt}...`);
      }
      Logger.info(url, {
        ...options,
        headers: "[redacted]",
        body: "[redacted]",
      });

      const response = await fetch(url, options);

      Logger.info(response);
      if (trackMaintenance && response.status === 503) {
        maintenanceStore.setMaintenance(true);
      }

      if (trackMaintenance && (response.status === 200 || response.status === 201)) {
        maintenanceStore.setMaintenance(false);
      }

      if (response.status === 401) {
        // Don't auto-logout if we're on an auth page (register, login, password reset)
        // These pages don't require authentication and shouldn't trigger logout
        const currentPath = router.pathname || '';
        const isAuthPage = currentPath.includes('/auth/') || 
                          currentPath.includes('/sign-up') || 
                          currentPath.includes('/login') ||
                          currentPath.includes('/recoverPassword');
        
        if (isAuthPage) {
          // Just throw the error without logging out
          throw new Error("Unauthorized");
        }

        // If we are already refreshing, queue this request
        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          })
            .then((token) => {
              if (options.headers) {
                (options.headers as any).Authorization = `Bearer ${token}` ;
              }
              return fetch(url, options);
            })
            .catch((err) => {
              throw err;
            });
        }

        isRefreshing = true;

        try {
          // Dynamic import to avoid circular dependency: API -> AuthSession -> API
          const { AuthSession } = require("./authSession");
          const data = await AuthSession.refresh();

          if (data && data.access_token) {
            // Update the original request's authorization header
            if (options.headers) {
              (options.headers as any).Authorization = `Bearer ${data.access_token}`;
            }

            processQueue(null, data.access_token);
            // Retry the original request
            return await fetch(url, options);
          }
        } catch (refreshErr) {
          processQueue(refreshErr, null);
        } finally {
          isRefreshing = false;
        }

        // If refresh failed or was not possible
        SessionStore.logout({ skipServerLogout: true });
        throw new Error("Unauthorized");
      }

      return response;
    } catch (err) {
      lastError = err;

      Logger.error(err);
      if (attempt < retries) {
        await new Promise((res) => setTimeout(res, delayMs));
      } else {
        throw lastError;
      }
    }
  }

  throw lastError;
}
