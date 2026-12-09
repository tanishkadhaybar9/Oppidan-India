import { apiClient, setAccessToken, setCsrfToken } from "./api";
import type {
  RegisterPayload,
  LoginPayload,
  ForgotPasswordPayload,
  ResetPasswordPayload,
  ChangePasswordPayload,
  AuthResponseData,
  SafeUser,
} from "../types/auth";

export const authService = {
  /**
   * Register a new company workspace and initialize its first OWNER account.
   */
  async register(payload: RegisterPayload): Promise<AuthResponseData> {
    const response = await apiClient<AuthResponseData>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
      skipAuth: true,
    });

    if (response.data?.accessToken) {
      setAccessToken(response.data.accessToken);
    }
    if (response.data?.csrfToken) {
      setCsrfToken(response.data.csrfToken);
    }

    if (!response.data) {
      throw new Error(response.message || "Failed to create company workspace");
    }

    return response.data;
  },

  /**
   * Log in an existing user.
   */
  async login(payload: LoginPayload): Promise<AuthResponseData> {
    const response = await apiClient<AuthResponseData>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
      skipAuth: true,
    });

    if (response.data?.accessToken) {
      setAccessToken(response.data.accessToken);
    }
    if (response.data?.csrfToken) {
      setCsrfToken(response.data.csrfToken);
    }

    if (!response.data) {
      throw new Error(response.message || "Failed to log in");
    }

    return response.data;
  },

  /**
   * Request password reset instructions.
   */
  async forgotPassword(payload: ForgotPasswordPayload): Promise<{ message: string }> {
    const response = await apiClient("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify(payload),
      skipAuth: true,
    });
    return { message: response.message };
  },

  /**
   * Reset password using single-use token.
   */
  async resetPassword(payload: ResetPasswordPayload): Promise<{ message: string }> {
    const response = await apiClient("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(payload),
      skipAuth: true,
    });
    return { message: response.message };
  },

  /**
   * Change password while authenticated.
   */
  async changePassword(payload: ChangePasswordPayload): Promise<{ message: string }> {
    const response = await apiClient("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return { message: response.message };
  },

  /**
   * Log out active session and clear cookies.
   */
  async logout(): Promise<void> {
    try {
      await apiClient("/api/auth/logout", {
        method: "POST",
      });
    } finally {
      setAccessToken(null);
      setCsrfToken(null);
    }
  },

  /**
   * Refresh session and retrieve new access token.
   */
  async refresh(): Promise<AuthResponseData> {
    const response = await apiClient<AuthResponseData>("/api/auth/refresh", {
      method: "POST",
      skipAuth: true,
    });

    if (response.data?.accessToken) {
      setAccessToken(response.data.accessToken);
    }
    if (response.data?.csrfToken) {
      setCsrfToken(response.data.csrfToken);
    }

    if (!response.data) {
      throw new Error("Unable to refresh session");
    }

    return response.data;
  },

  /**
   * Fetch current authenticated user.
   */
  async getCurrentUser(): Promise<SafeUser> {
    const response = await apiClient<{ user: SafeUser }>("/api/auth/me", {
      method: "GET",
    });

    if (!response.data?.user) {
      throw new Error("User profile not found");
    }

    return response.data.user;
  },
};
