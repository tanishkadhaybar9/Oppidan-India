import crypto from "crypto";
import { prisma } from "../lib/prisma.js";
import { hashPassword, comparePassword } from "../utils/password.js";
import { logAudit } from "../audit/audit.service.js";
import { getPermissionsForRole, getRoleScope } from "../permissions/permissions.js";
import { logger } from "../utils/logger.js";
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  hashToken,
} from "../utils/jwt.js";
import { Prisma, UserRole, UserStatus, EmploymentStatus } from "../generated/prisma/client.js";
import type {
  RegisterInput,
  LoginInput,
  AuthSessionResult,
  SafeUser,
  ResetPasswordInput,
  ChangePasswordInput,
} from "./auth.types.js";

const REFRESH_TOKEN_EXPIRY_DAYS = 7;
const PASSWORD_RESET_EXPIRY_MINUTES = Number(process.env.PASSWORD_RESET_EXPIRES_MINUTES || 15);
const MAX_FAILED_LOGIN_ATTEMPTS = Number(process.env.MAX_FAILED_LOGIN_ATTEMPTS || 5);
const ACCOUNT_LOCK_MINUTES = Number(process.env.ACCOUNT_LOCK_MINUTES || 15);

interface ClientMeta {
  ipAddress?: string;
  userAgent?: string;
}

export class AuthService {
  /**
   * Helper to format a safe user object without sensitive fields.
   */
  private static toSafeUser(user: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    status: UserStatus;
    companyId: string;
    createdAt: Date;
    updatedAt: Date;
    company?: { name: string };
    employee?: {
      id: string;
      departmentId: string | null;
      department?: { name: string } | null;
    } | null;
  }): SafeUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      companyId: user.companyId,
      companyName: user.company?.name,
      employeeId: user.employee?.id ?? null,
      departmentId: user.employee?.departmentId ?? null,
      departmentName: user.employee?.department?.name ?? null,
      scope: getRoleScope(user.role),
      permissions: getPermissionsForRole(user.role),
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  /**
   * Helper to create session tokens and persist the hashed refresh token.
   */
  private static async createSession(
    user: SafeUser,
    meta?: ClientMeta
  ): Promise<AuthSessionResult> {
    const accessToken = generateAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
    });

    const tokenId = crypto.randomUUID();
    const refreshToken = generateRefreshToken({
      userId: user.id,
      tokenId,
    });

    const tokenHash = hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

    await prisma.refreshToken.create({
      data: {
        id: tokenId,
        tokenHash,
        userId: user.id,
        expiresAt,
        revoked: false,
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      },
    });

    return {
      user,
      accessToken,
      refreshToken,
    };
  }

  /**
   * Register a brand-new company workspace and its initial OWNER in a serializable transaction.
   * Rejects duplicate company workspaces so existing companies must use controlled provisioning.
   */
  static async register(input: RegisterInput, meta?: ClientMeta): Promise<AuthSessionResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const trimmedCompanyName = input.companyName.trim();
    const trimmedName = input.name.trim();
    const passwordHash = await hashPassword(input.password);

    let createdResult: {
      user: {
        id: string;
        name: string;
        email: string;
        role: UserRole;
        status: UserStatus;
        companyId: string;
        createdAt: Date;
        updatedAt: Date;
      };
      company: { id: string; name: string };
      employee: { id: string; departmentId: string | null };
    };

    try {
      createdResult = await prisma.$transaction(
        async (tx) => {
          const existingUser = await tx.user.findUnique({
            where: { email: normalizedEmail },
            select: { id: true },
          });
          if (existingUser) {
            const error = new Error("An account with this email address already exists");
            (error as unknown as { statusCode: number }).statusCode = 409;
            throw error;
          }

          const existingCompany = await tx.company.findFirst({
            where: { name: { equals: trimmedCompanyName, mode: "insensitive" } },
            select: { id: true },
          });
          if (existingCompany) {
            const error = new Error(
              "A workspace with this company name already exists. Additional accounts must be provisioned by your company Owner or HR Admin."
            );
            (error as unknown as { statusCode: number }).statusCode = 409;
            throw error;
          }

          const ownerRole = await tx.role.findUnique({
            where: { code: UserRole.OWNER },
            select: { id: true },
          });

          const company = await tx.company.create({
            data: { name: trimmedCompanyName },
            select: { id: true, name: true },
          });

          const user = await tx.user.create({
            data: {
              name: trimmedName,
              email: normalizedEmail,
              passwordHash,
              role: UserRole.OWNER,
              roleId: ownerRole?.id ?? null,
              status: UserStatus.ACTIVE,
              companyId: company.id,
            },
          });

          const employee = await tx.employee.create({
            data: {
              companyId: company.id,
              userId: user.id,
              name: user.name,
              email: user.email,
              employeeCode: "EMP-0001",
              role: "OWNER",
              status: EmploymentStatus.ACTIVE,
            },
            select: { id: true, departmentId: true },
          });

          await tx.auditLog.create({
            data: {
              companyId: company.id,
              userId: user.id,
              userName: user.name,
              userEmail: user.email,
              userRole: user.role,
              action: "WORKSPACE_CREATED",
              module: "AUTH",
              recordId: company.id,
              description: `Workspace "${company.name}" created with initial OWNER "${user.email}"`,
              details: {
                companyId: company.id,
                ownerUserId: user.id,
                employeeId: employee.id,
              },
              ipAddress: meta?.ipAddress || null,
              userAgent: meta?.userAgent || null,
            },
          });

          return { user, company, employee };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      );
    } catch (err: unknown) {
      const prismaErr = err as { code?: string; statusCode?: number };
      if (!prismaErr?.statusCode && (prismaErr?.code === "P2002" || prismaErr?.code === "P2034")) {
        const conflict = new Error(
          "Workspace or email registration conflicted with an existing or concurrent request."
        );
        (conflict as unknown as { statusCode: number }).statusCode = 409;
        throw conflict;
      }
      throw err;
    }

    const safeUser = this.toSafeUser({
      ...createdResult.user,
      company: { name: createdResult.company.name },
      employee: {
        id: createdResult.employee.id,
        departmentId: createdResult.employee.departmentId,
        department: null,
      },
    });

    return this.createSession(safeUser, meta);
  }

  /**
   * Authenticate a user via email and password with lockout & failure audit logging.
   */
  static async login(input: LoginInput, meta?: ClientMeta): Promise<AuthSessionResult> {
    const normalizedEmail = input.email.trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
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
      const error = new Error("Invalid email or password");
      (error as unknown as { statusCode: number }).statusCode = 401;
      throw error;
    }

    // Check account lockout
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await logAudit({
        companyId: user.companyId,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        action: "LOGIN_BLOCKED",
        module: "AUTH",
        recordId: user.id,
        description: `Login attempt blocked for locked account "${user.email}"`,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });

      const error = new Error("Too many failed login attempts. Account temporarily locked. Please try again later.");
      (error as unknown as { statusCode: number }).statusCode = 429;
      throw error;
    }

    const isPasswordValid = await comparePassword(input.password, user.passwordHash);
    if (!isPasswordValid) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;
      const lockedUntil = shouldLock
        ? new Date(Date.now() + ACCOUNT_LOCK_MINUTES * 60 * 1000)
        : null;

      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          lockedUntil,
        },
      });

      await logAudit({
        companyId: user.companyId,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        action: "LOGIN_FAILED",
        module: "AUTH",
        recordId: user.id,
        description: `Failed login attempt (${nextAttempts}/${MAX_FAILED_LOGIN_ATTEMPTS}) for "${user.email}"`,
        details: { failedLoginAttempts: nextAttempts, locked: shouldLock },
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });

      const error = new Error("Invalid email or password");
      (error as unknown as { statusCode: number }).statusCode = 401;
      throw error;
    }

    // Check account status
    if (user.status !== UserStatus.ACTIVE) {
      await logAudit({
        companyId: user.companyId,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        action: "LOGIN_INACTIVE_REJECTED",
        module: "AUTH",
        recordId: user.id,
        description: `Login rejected for inactive account "${user.email}"`,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });

      const error = new Error(
        "Your account has been deactivated. Please contact your company administrator."
      );
      (error as unknown as { statusCode: number }).statusCode = 403;
      throw error;
    }

    // Reset failure counters and record last login
    await prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    await logAudit({
      companyId: user.companyId,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      userRole: user.role,
      action: "LOGIN",
      module: "AUTH",
      recordId: user.id,
      description: `User "${user.name}" (${user.role}) logged in successfully`,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    const safeUser = this.toSafeUser(user);
    return this.createSession(safeUser, meta);
  }

  /**
   * Rotate refresh token and issue a fresh access token.
   */
  static async refreshSession(rawRefreshToken: string, meta?: ClientMeta): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      const error = new Error("Refresh token required");
      (error as unknown as { statusCode: number }).statusCode = 401;
      throw error;
    }

    let payload;
    try {
      payload = verifyRefreshToken(rawRefreshToken);
    } catch {
      const error = new Error("Invalid or expired session. Please sign in again.");
      (error as unknown as { statusCode: number }).statusCode = 401;
      throw error;
    }

    const tokenHash = hashToken(rawRefreshToken);

    const storedToken = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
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
        },
      },
    });

    // Detect reuse of revoked token (possible compromise) -> revoke all tokens for this user!
    if (!storedToken || storedToken.revoked) {
      if (storedToken && storedToken.revoked) {
        await prisma.refreshToken.updateMany({
          where: { userId: payload.userId, revoked: false },
          data: { revoked: true, revokedAt: new Date() },
        });
      }
      const error = new Error("Invalid session. Please sign in again.");
      (error as unknown as { statusCode: number }).statusCode = 401;
      throw error;
    }

    // Check expiration
    if (new Date() > storedToken.expiresAt) {
      await prisma.refreshToken.update({
        where: { id: storedToken.id },
        data: { revoked: true, revokedAt: new Date() },
      });
      const error = new Error("Session has expired. Please sign in again.");
      (error as unknown as { statusCode: number }).statusCode = 401;
      throw error;
    }

    const user = storedToken.user;
    if (user.status !== UserStatus.ACTIVE) {
      const error = new Error("Your account has been deactivated.");
      (error as unknown as { statusCode: number }).statusCode = 403;
      throw error;
    }

    // Invalidate old refresh token (Token Rotation)
    await prisma.refreshToken.update({
      where: { id: storedToken.id },
      data: { revoked: true, revokedAt: new Date() },
    });

    const safeUser = this.toSafeUser(user);
    return this.createSession(safeUser, meta);
  }

  /**
   * Revoke active session on logout and record audit log.
   */
  static async logout(rawRefreshToken?: string, meta?: ClientMeta): Promise<void> {
    if (!rawRefreshToken) return;

    try {
      const tokenHash = hashToken(rawRefreshToken);
      const tokenRecord = await prisma.refreshToken.findUnique({
        where: { tokenHash },
        include: { user: true },
      });

      await prisma.refreshToken.updateMany({
        where: { tokenHash, revoked: false },
        data: { revoked: true, revokedAt: new Date() },
      });

      if (tokenRecord?.user) {
        await logAudit({
          companyId: tokenRecord.user.companyId,
          userId: tokenRecord.user.id,
          userName: tokenRecord.user.name,
          userEmail: tokenRecord.user.email,
          userRole: tokenRecord.user.role,
          action: "LOGOUT",
          module: "AUTH",
          recordId: tokenRecord.user.id,
          description: `User "${tokenRecord.user.name}" logged out`,
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
        });
      }
    } catch {
      // Graceful logout even if token lookup fails
    }
  }

  /**
   * Revoke all active refresh sessions for a user.
   */
  static async revokeAllUserSessions(
    userId: string,
    companyId: string,
    actor?: { id: string; name: string; email: string; role: string }
  ): Promise<void> {
    await prisma.refreshToken.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true, revokedAt: new Date() },
    });

    if (actor) {
      await logAudit({
        companyId,
        userId: actor.id,
        userName: actor.name,
        userEmail: actor.email,
        userRole: actor.role,
        action: "SESSIONS_REVOKED",
        module: "AUTH",
        recordId: userId,
        description: `All active sessions revoked for user ${userId}`,
      });
    }
  }

  /**
   * Initiate forgot-password flow without leaking whether email exists.
   * Never stores plaintext tokens in DB or returns tokens in API responses.
   */
  static async requestPasswordReset(email: string, meta?: ClientMeta): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      return;
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_EXPIRY_MINUTES * 60 * 1000);

    await prisma.$transaction(async (tx) => {
      // Invalidate any prior unused tokens for this user
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });

      await tx.passwordResetToken.create({
        data: {
          tokenHash,
          userId: user.id,
          expiresAt,
        },
      });
    });

    await logAudit({
      companyId: user.companyId,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      userRole: user.role,
      action: "PASSWORD_RESET_REQUESTED",
      module: "AUTH",
      recordId: user.id,
      description: `Password reset requested for "${user.email}"`,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    if (process.env.NODE_ENV === "development") {
      logger.info(`[DEV_PASSWORD_RESET] Reset link token generated for ${user.email}: ${rawToken}`);
    }
  }

  /**
   * Complete password reset using a single-use hashed token and revoke existing sessions.
   */
  static async resetPassword(input: ResetPasswordInput, meta?: ClientMeta): Promise<void> {
    const tokenHash = hashToken(input.token.trim());

    const resetRecord = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!resetRecord || resetRecord.usedAt || resetRecord.expiresAt < new Date()) {
      const error = new Error("Invalid or expired password reset token.");
      (error as unknown as { statusCode: number }).statusCode = 400;
      throw error;
    }

    if (resetRecord.user.status !== UserStatus.ACTIVE) {
      const error = new Error("Account is inactive. Contact your administrator.");
      (error as unknown as { statusCode: number }).statusCode = 403;
      throw error;
    }

    const newPasswordHash = await hashPassword(input.password);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: resetRecord.userId },
        data: {
          passwordHash: newPasswordHash,
          passwordChangedAt: now,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

      await tx.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: now },
      });

      await tx.refreshToken.updateMany({
        where: { userId: resetRecord.userId, revoked: false },
        data: { revoked: true, revokedAt: now },
      });
    });

    await logAudit({
      companyId: resetRecord.user.companyId,
      userId: resetRecord.user.id,
      userName: resetRecord.user.name,
      userEmail: resetRecord.user.email,
      userRole: resetRecord.user.role,
      action: "PASSWORD_RESET",
      module: "AUTH",
      recordId: resetRecord.user.id,
      description: `Password reset completed and all sessions revoked for "${resetRecord.user.email}"`,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });
  }

  /**
   * Authenticated password change with session revocation.
   */
  static async changePassword(
    userId: string,
    input: ChangePasswordInput,
    meta?: ClientMeta
  ): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      const error = new Error("Account not found or inactive.");
      (error as unknown as { statusCode: number }).statusCode = 403;
      throw error;
    }

    const valid = await comparePassword(input.currentPassword, user.passwordHash);
    if (!valid) {
      const error = new Error("Current password is incorrect.");
      (error as unknown as { statusCode: number }).statusCode = 401;
      throw error;
    }

    const newPasswordHash = await hashPassword(input.newPassword);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newPasswordHash,
          passwordChangedAt: now,
        },
      });

      await tx.refreshToken.updateMany({
        where: { userId: user.id, revoked: false },
        data: { revoked: true, revokedAt: now },
      });
    });

    await logAudit({
      companyId: user.companyId,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      userRole: user.role,
      action: "PASSWORD_CHANGE",
      module: "AUTH",
      recordId: user.id,
      description: `User "${user.email}" changed their password`,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });
  }

  /**
   * Get user profile by ID with authoritative role permissions and scope.
   */
  static async getCurrentUser(userId: string): Promise<SafeUser> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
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
      const error = new Error("User not found");
      (error as unknown as { statusCode: number }).statusCode = 404;
      throw error;
    }

    if (user.status !== UserStatus.ACTIVE) {
      const error = new Error("Account is inactive");
      (error as unknown as { statusCode: number }).statusCode = 403;
      throw error;
    }

    return this.toSafeUser(user);
  }
}
