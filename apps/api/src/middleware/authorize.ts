import type { Request, Response, NextFunction } from "express";
import { UserRole } from "../generated/prisma/client.js";
import { Permission, hasPermission } from "../permissions/permissions.js";
import {
  resolveScopeContext,
  canAccessDepartmentRecord,
  canAccessEmployeeRecord,
} from "../permissions/scope.js";
import { logAudit } from "../audit/audit.service.js";

function logUnauthorizedAttempt(req: Request, reason: string) {
  if (!req.user) return;
  logAudit({
    companyId: req.user.companyId,
    userId: req.user.id,
    userName: req.user.name,
    userEmail: req.user.email,
    userRole: req.user.role,
    action: "UNAUTHORIZED_ACCESS",
    module: "SECURITY",
    recordId: req.originalUrl,
    description: `Denied access to ${req.method} ${req.originalUrl}: ${reason}`,
    details: {
      method: req.method,
      path: req.originalUrl,
      reason,
    },
    ipAddress: req.ip,
    userAgent: req.get("user-agent") || undefined,
  }).catch(() => {});
}

/**
 * Role-based Authorization Middleware (`authorize` / `authorizeRole`).
 * Denies access by default unless req.user role matches one of allowedRoles.
 */
export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      logUnauthorizedAttempt(req, `Role ${req.user.role} not in [${allowedRoles.join(", ")}]`);
      res.status(403).json({
        success: false,
        message: "Forbidden: You do not have the required role to perform this action.",
      });
      return;
    }

    next();
  };
}

export const authorizeRole = authorize;

/**
 * Permission-based Authorization Middleware (`requirePermission` / `authorizePermission`).
 * Denies access by default unless req.user has the required permission.
 */
export function requirePermission(requiredPermission: Permission) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required. Please sign in.",
      });
      return;
    }

    if (!hasPermission(req.user.role, requiredPermission)) {
      logUnauthorizedAttempt(req, `Missing permission ${requiredPermission}`);
      res.status(403).json({
        success: false,
        message: `Forbidden: You do not have permission (${requiredPermission}) to perform this action.`,
      });
      return;
    }

    next();
  };
}

export const authorizePermission = requirePermission;

/**
 * Requires at least ONE of the listed permissions.
 */
export function requireAnyPermission(...permissions: Permission[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required. Please sign in.",
      });
      return;
    }

    const allowed = permissions.some((p) => hasPermission(req.user!.role, p));
    if (!allowed) {
      logUnauthorizedAttempt(req, `Missing any of [${permissions.join(", ")}]`);
      res.status(403).json({
        success: false,
        message: "Forbidden: You do not have sufficient permissions to perform this action.",
      });
      return;
    }

    next();
  };
}

/**
 * Helper/Middleware to ensure an operation is strictly scoped to the user's company.
 */
export function enforceCompanyScope(
  req: Request,
  res: Response,
  targetCompanyId: string,
  next: NextFunction
): void {
  if (!req.user || req.user.companyId !== targetCompanyId) {
    logUnauthorizedAttempt(req, `Cross-company access attempt toward ${targetCompanyId}`);
    res.status(403).json({
      success: false,
      message: "Forbidden: Cross-company access is strictly prohibited.",
    });
    return;
  }
  next();
}

/**
 * Express middleware verifying that any companyId supplied in params/query/body
 * matches the authenticated user's companyId.
 */
export function authorizeCompany() {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, message: "Authentication required." });
      return;
    }

    const suppliedCompanyId =
      (req.params?.companyId as string | undefined) ||
      (req.query?.companyId as string | undefined) ||
      (req.body?.companyId as string | undefined);

    if (suppliedCompanyId && suppliedCompanyId !== req.user.companyId) {
      logUnauthorizedAttempt(req, `Supplied companyId ${suppliedCompanyId} mismatch`);
      res.status(403).json({
        success: false,
        message: "Forbidden: Cross-company access is strictly prohibited.",
      });
      return;
    }

    next();
  };
}

/**
 * Express middleware verifying department-level access for DEPARTMENT_MANAGER
 * (OWNER and HR_ADMIN pass; others are checked against their managed departments).
 */
export function authorizeDepartment(paramName = "id") {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: "Authentication required." });
        return;
      }

      const rawId = req.params?.[paramName];
      const departmentId = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!departmentId) {
        next();
        return;
      }

      const ctx =
        req.scopeContext ||
        (await resolveScopeContext({
          id: req.user.id,
          companyId: req.user.companyId,
          role: req.user.role,
        }));

      const allowed = await canAccessDepartmentRecord(ctx, departmentId);
      if (!allowed) {
        logUnauthorizedAttempt(req, `Department scope denied for department ${departmentId}`);
        res.status(403).json({
          success: false,
          message: "Forbidden: You are not authorized to access this department.",
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Express middleware verifying employee-level scope (COMPANY / DEPARTMENT / SUPERVISED / OWN).
 */
export function authorizeAssignedEmployee(paramName = "id") {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: "Authentication required." });
        return;
      }

      const rawId = req.params?.[paramName];
      const targetEmployeeId = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!targetEmployeeId) {
        next();
        return;
      }

      const ctx =
        req.scopeContext ||
        (await resolveScopeContext({
          id: req.user.id,
          companyId: req.user.companyId,
          role: req.user.role,
        }));

      const allowed = await canAccessEmployeeRecord(ctx, targetEmployeeId);
      if (!allowed) {
        logUnauthorizedAttempt(req, `Employee scope denied for employee ${targetEmployeeId}`);
        res.status(403).json({
          success: false,
          message: "Forbidden: You are not authorized to access this employee record.",
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
