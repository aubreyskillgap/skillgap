import { API, ApiErrorCodes } from "./api";
import { Logger } from "./logger";
import { SessionStore } from "./sessionStore";

interface IAccountRecovery {
  email: string | null;
  code: string | null;
}

export const recovery: IAccountRecovery = {
  email: null,
  code: null,
};

export class AuthSession {
  static isAuthenticated = SessionStore.isAuthenticated;
  static loadState = SessionStore.loadState;

  static refresh = async () => {
    const refreshToken = SessionStore.refreshToken();
    if (!refreshToken) return null;

    try {
      // We use raw fetch here to avoid interceptor loop if we were using API.POST
      const ApiBaseUrl = process.env.EXPO_PUBLIC_BASE_API_URL;
      const response = await fetch(`${ApiBaseUrl}/auth/refresh`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${refreshToken}`,
          "Content-Type": "application/json",
        },
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.data) {
          await SessionStore.setTokens(
            data.data.access_token,
            data.data.refresh_token
          );
          return data.data;
        }
      }
      return null;
    } catch (e) {
      Logger.error("Failed to refresh tokens", e);
      return null;
    }
  };
  
  static login = async (
    email: string,
    password: string
  ): Promise<
    { success: true; data: any } | { success: false; message: string }
  > => {
    try {
      return API.POST("/auth/login", {
        email: email,
        password: password,
        source: 'mobile',
      })
        .then(async (response) => {
          Logger.info(response);
          
          if (response.success && response.data) {
            await SessionStore.setTokens(response.data.access_token, response.data.refresh_token);
            Logger.info("Login successful", response.data);

            return { success: true, data: response.data } as const;
          }

          const errorMessage =
            response.message || "Invalid email or password.";
          return { success: false, message: errorMessage } as const;
        })
        .catch((err: any) => {
          Logger.error(err);
          return {
            success: false,
            message: err.message || "Network error, please try again.",
          } as const;
        });
    } catch (e) {
      Logger.error(e);
      return {
        success: false,
        message: "An unexpected error occurred.",
      } as const;
    }
  };

  static signup = (
    firstName: string,
    lastName: string,
    email: string,
    country: string,
    phoneNumber: string,
    password: string,
    username: string,
    confirmPassword: string,
    profileImage?: any
  ) => {
    try {
      const formData = new FormData();
      formData.append("firstname", firstName);
      formData.append("lastname", lastName);
      formData.append("email", email);
      formData.append("country", country);
      formData.append("phone", phoneNumber);
      formData.append("password", password);
      formData.append("confirmPassword", confirmPassword);
      formData.append("username", username);

      if (profileImage) {
        formData.append("profilePhoto", {
          uri: profileImage.uri,
          type: profileImage.type,
          name: profileImage.name,
        } as any);
      }

      return API.PostFormData("/auth/register", formData)
        .then(async (response) => {
          const reply = { success: false, error: "" };

          if (response.success) {
            reply.success = true;
            return reply;
          }

          const errorCode = response.errorCode;
          if (errorCode === ApiErrorCodes.NotAllowed) {
            reply.error = "Email address already used, please login.";
          }

          return reply;
        })
        .catch((err: any) => {
          Logger.error(err);
          return {
            success: false,
            error: err.message || "Something went wrong, please try again.",
          };
        });
    } catch (err) {
      Logger.error(err);
      return {
        success: false,
        error: "Something went wrong, please try again.",
      };
    }
  };

  static verifyEmail = (code: string) => {
    return API.POST("/identity/verifyEmail", {
      code: code,
    })
      .then(async (response) => {
        return response.success;
      })
      .catch((err) => {
        Logger.error(err);
        return false;
      });
  };

  static sendVerifyCode = () => {
    return API.GET("/identity/sendVerifyCode").catch((err) => {
      Logger.error(err);
      throw err;
    });
  };

  static sendPasswordResetCode = (email: string) => {
    recovery.email = email;

    return API.POST("/auth/forgot-password", {
      email: email,
    })
      .then(async (response) => {
        return true;
      });
  };

  static validatePasswordResetCode = (code: string) => {
    recovery.code = code;

    return API.POST("/auth/verify-otp", {
      email: recovery.email,
      otp: code,
    })
      .then(async (response) => {
        return response;
      });
  };

  static resetPassword = (password: string) => {
    return API.POST("/auth/reset-password", {
      email: recovery.email,
      otp: recovery.code,
      newPassword: password,
    })
      .then(async (response) => {
        return true;
      });
  };

  static createPin = (pin: string) => {
    return API.POST("/auth/create-pin", {
      pin: pin,
    })
      .then(async (response) => {
        if (response.success) {
          return { success: true };
        }
        return { success: false, error: response.error || "Failed to create PIN" };
      })
      .catch((err) => {
        Logger.error(err);
        return {
          success: false,
          error: err.message || "Something went wrong, please try again.",
        };
      });
  };

  static getSubcategories = () => {
    return API.GET("/categories/subcategories")
      .then((response) => {
        if (response.success) {
          return response.data;
        }
        throw new Error(response.message || "Failed to fetch categories");
      })
      .catch((err) => {
        Logger.error(err);
        throw err;
      });
  };

  static savePreferredCategories = (categoryIds: string[]) => {
    return API.POST("/users/preferred-categories", {
      categoryIds: categoryIds,
    })
      .then((response) => {
        if (response.success) {
          return { success: true };
        }
        return { success: false, error: response.error || response.message || "Failed to save preferences" };
      })
      .catch((err) => {
        Logger.error(err);
        return {
          success: false,
          error: err.message || "Something went wrong, please try again.",
        };
      });
  };

  static getPreferredCategories = () => {
    return API.GET("/users/me/preferred-categories")
      .then((response) => {
        if (response.success) {
          return response.data;
        }
        throw new Error(response.message || "Failed to fetch preferred categories");
      })
      .catch((err) => {
        Logger.error(err);
        throw err;
      });
  };

  static checkEmailAvailability = async (email: string): Promise<{ available: boolean }> => {
    try {
      const response = await API.GET(`/auth/check-email?email=${encodeURIComponent(email)}`);
      return { available: !!response.data.available };
    } catch (err) {
      Logger.error(err);
      return { available: true }; // Assume available on error to not block user
    }
  };

  static checkUsernameAvailability = async (username: string): Promise<{ available: boolean }> => {
    try {
      const response = await API.GET(`/auth/check-username?username=${encodeURIComponent(username)}`);
      return { available: !!response.data.available };
    } catch (err) {
      Logger.error(err);
      return { available: true };
    }
  };

  static checkPhoneAvailability = async (phone: string): Promise<{ available: boolean }> => {
    try {
      const response = await API.GET(`/auth/check-phone?phone=${encodeURIComponent(phone)}`);
      return { available: !!response.data.available };
    } catch (err) {
      Logger.error(err);
      return { available: true };
    }
  };

  static logout = SessionStore.logout;
}
