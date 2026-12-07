import type { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../utils/jwt.js";
import { prisma } from "../lib/prisma.js";
import { UserStatus } from "../generated/prisma/client.js";
import { getPermissionsForRole, getRoleScope } from "../permissions/permissions.js";
import { resolveScopeContext } from "../permissions/scope.js";

/**
 * Authentication Middleware (`authenticate` / `authenticateUser`).
 * Validates JWT Access Token from Authorization header (or HttpOnly cookie),
 * verifies active status in the database, rejects tokens issued before password changes,
 * and attaches authoritative req.user and req.scopeContext.
 */
export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    let token: string | undefined;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    } else if (req.cookies?.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      res.status(401).json({
        success: false,
        message: "Authentication required. Please sign in.",
      });
      return;
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      res.status(401).json({
        success: false,
        message: "Invalid or expired access token.",
      });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: {
        company: true,
        employee: {
          select: {
            id: true,
            departmentId: true,
            department: { select: { name: true } },
          },
        },
      },
    });

    if (!user) {
      res.status(401).json({
        success: false,
        message: "User account no longer exists.",
      });
      return;
    }

    if (user.status !== UserStatus.ACTIVE) {
      res.status(403).json({
        success: false,
        message: "Your account is inactive. Please contact your company administrator.",
      });
      return;
    }

    // Invalidate tokens issued prior to password change/reset
    if (user.passwordChangedAt && payload.iat) {
      const changedAtSec = Math.floor(user.passwordChangedAt.getTime() / 1000);
      if (payload.iat < changedAtSec) {
        res.status(401).json({
          success: false,
          message: "Session expired due to password change. Please sign in again.",
        });
        return;
      }
    }

    // Never trust role or companyId inside JWT if database changed; always derive from DB
    const permissions = getPermissionsForRole(user.role);
    const scope = getRoleScope(user.role);

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      companyId: user.companyId,
      companyName: user.company.name,
      employeeId: user.employee?.id ?? null,
      departmentId: user.employee?.departmentId ?? null,
      departmentName: user.employee?.department?.name ?? null,
      scope,
      permissions,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    req.scopeContext = await resolveScopeContext({
      id: user.id,
      companyId: user.companyId,
      role: user.role,
    });

    next();
  } catch (error) {
    next(error);
  }
}

export const authenticateUser = authenticate;
