import type { Request, Response, NextFunction } from "express";
import { AuthService } from "./auth.service.js";
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
} from "./auth.validation.js";
import {
  CSRF_COOKIE_NAME,
  generateCsrfToken,
  getCsrfCookieOptions,
} from "../middleware/csrf.js";

const REFRESH_COOKIE_NAME = "refreshToken";
const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? ("strict" as const) : ("lax" as const),
    path: "/api/auth",
    maxAge: COOKIE_MAX_AGE_MS,
  };
}

function getClientMeta(req: Request) {
  return {
    ipAddress: req.ip,
    userAgent: req.get("user-agent") || undefined,
  };
}

export class AuthController {
  /**
   * Register a brand-new company workspace and assign the first user as OWNER.
   * Rejects any client-supplied role, companyId, or status manipulation.
   */
  static async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      if (
        body.role !== undefined ||
        body.companyId !== undefined ||
        body.status !== undefined
      ) {
        res.status(403).json({
          success: false,
          message:
            "Forbidden: Role, status, and companyId cannot be supplied during workspace registration.",
        });
        return;
      }

      const validatedData = registerSchema.parse(req.body);
      const result = await AuthService.register(validatedData, getClientMeta(req));

      res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getCookieOptions());
      const csrfToken = generateCsrfToken();
      res.cookie(CSRF_COOKIE_NAME, csrfToken, getCsrfCookieOptions());

      res.status(201).json({
        success: true,
        message: "Workspace registered successfully",
        data: {
          user: result.user,
          accessToken: result.accessToken,
          csrfToken,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Issue a CSRF token cookie for browser sessions.
   */
  static async csrfToken(_req: Request, res: Response): Promise<void> {
    const token = generateCsrfToken();
    res.cookie(CSRF_COOKIE_NAME, token, getCsrfCookieOptions());
    res.status(200).json({
      success: true,
      data: { csrfToken: token },
    });
  }

  /**
   * Log in an existing user.
   */
  static async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validatedData = loginSchema.parse(req.body);
      const result = await AuthService.login(validatedData, getClientMeta(req));

      // Store refresh token in secure HttpOnly cookie + issue CSRF cookie
      res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getCookieOptions());
      const csrfToken = generateCsrfToken();
      res.cookie(CSRF_COOKIE_NAME, csrfToken, getCsrfCookieOptions());

      res.status(200).json({
        success: true,
        message: "Logged in successfully",
        data: {
          user: result.user,
          accessToken: result.accessToken,
          csrfToken,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Refresh session and rotate refresh token.
   */
  static async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;

      if (!rawRefreshToken) {
        res.status(401).json({
          success: false,
          message: "No active session found. Please sign in.",
        });
        return;
      }

      const result = await AuthService.refreshSession(rawRefreshToken, getClientMeta(req));

      res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getCookieOptions());
      const csrfToken = generateCsrfToken();
      res.cookie(CSRF_COOKIE_NAME, csrfToken, getCsrfCookieOptions());

      res.status(200).json({
        success: true,
        message: "Session refreshed successfully",
        data: {
          user: result.user,
          accessToken: result.accessToken,
          csrfToken,
        },
      });
    } catch (error) {
      res.clearCookie(REFRESH_COOKIE_NAME, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "strict" : "lax",
        path: "/api/auth",
      });
      next(error);
    }
  }

  /**
   * Logout user, revoke refresh token, and clear cookies.
   */
  static async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;

      if (rawRefreshToken) {
        await AuthService.logout(rawRefreshToken, getClientMeta(req));
      }

      res.clearCookie(REFRESH_COOKIE_NAME, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "strict" : "lax",
        path: "/api/auth",
      });
      res.clearCookie(CSRF_COOKIE_NAME, { path: "/" });

      res.status(200).json({
        success: true,
        message: "Logged out successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Revoke all active sessions for the current user.
   */
  static async revokeSessions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: "Unauthorized" });
        return;
      }

      await AuthService.revokeAllUserSessions(req.user.id, req.user.companyId, req.user);
      res.clearCookie(REFRESH_COOKIE_NAME, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "strict" : "lax",
        path: "/api/auth",
      });

      res.status(200).json({
        success: true,
        message: "All active sessions have been revoked.",
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Initiate forgot password flow.
   */
  static async forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email } = forgotPasswordSchema.parse(req.body);
      await AuthService.requestPasswordReset(email, getClientMeta(req));

      res.status(200).json({
        success: true,
        message:
          "If an active account exists with that email, password reset instructions have been issued.",
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Complete password reset using token.
   */
  static async resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = resetPasswordSchema.parse(req.body);
      await AuthService.resetPassword(input, getClientMeta(req));

      res.status(200).json({
        success: true,
        message: "Password has been reset successfully. Please sign in with your new password.",
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Change password while authenticated.
   */
  static async changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: "Unauthorized" });
        return;
      }
      const input = changePasswordSchema.parse(req.body);
      await AuthService.changePassword(req.user.id, input, getClientMeta(req));

      res.status(200).json({
        success: true,
        message: "Password updated successfully. Please sign in again.",
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get current authenticated user profile.
   */
  static async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
        return;
      }

      const user = await AuthService.getCurrentUser(req.user.id);

      res.status(200).json({
        success: true,
        message: "Current user profile retrieved",
        data: {
          user,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}
