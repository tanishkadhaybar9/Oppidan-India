import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";

export const CSRF_COOKIE_NAME = "csrfToken";
export const CSRF_HEADER_NAME = "x-csrf-token";

export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function getCsrfCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: false, // Readable by frontend JS to echo in X-CSRF-Token header
    secure: isProduction,
    sameSite: isProduction ? ("none" as const) : ("lax" as const),
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

/**
 * CSRF protection for cookie-authenticated state-changing requests.
 * - Safe methods (GET, HEAD, OPTIONS) are exempt.
 * - Requests authenticated explicitly via `Authorization: Bearer <token>` are immune to CSRF.
 * - Pre-auth public endpoints (login, forgot-password, reset-password) are exempt.
 * - Any state-changing request relying on browser cookies (`refreshToken` or `accessToken`)
 *   must present a matching `X-CSRF-Token` header when the `csrfToken` cookie is set.
 */
export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    next();
    return;
  }

  // Bearer token auth is not automatically attached by browsers, so it is CSRF-safe
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    next();
    return;
  }

  // Exempt pre-session public endpoints and refresh (cross-site reloads cannot read API's csrf cookie)
  const exemptPaths = [
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/refresh",
    "/api/auth/forgot-password",
    "/api/auth/reset-password",
  ];
  if (exemptPaths.some((p) => req.path === p || req.originalUrl.startsWith(p))) {
    next();
    return;
  }

  const hasAuthCookie = Boolean(req.cookies?.refreshToken || req.cookies?.accessToken);
  if (!hasAuthCookie) {
    next();
    return;
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.get(CSRF_HEADER_NAME);

  // Enforce double-submit CSRF check whenever csrfToken cookie is present
  // (or on cookie-based mutations when browser session is active)
  if (cookieToken) {
    if (
      !headerToken ||
      cookieToken.length !== headerToken.length ||
      !crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken))
    ) {
      res.status(403).json({
        success: false,
        message: "CSRF validation failed. Please refresh the page and try again.",
      });
      return;
    }
  }

  next();
}
