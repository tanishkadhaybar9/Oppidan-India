import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { hashPassword } from "../utils/password.js";
import { logAudit } from "../audit/audit.service.js";
import { UserRole, UserStatus } from "../generated/prisma/client.js";
import { passwordRegex, passwordRuleMessage } from "../auth/auth.validation.js";
import type { CreateUserPayload, UpdateUserPayload, ListUsersQuery } from "./user.types.js";

const VALID_ROLES = [
  UserRole.OWNER,
  UserRole.HR_ADMIN,
  UserRole.DEPARTMENT_MANAGER,
  UserRole.SUPERVISOR,
  UserRole.EMPLOYEE,
] as const;

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(100).regex(passwordRegex, passwordRuleMessage),
  role: z.enum(VALID_ROLES).default(UserRole.EMPLOYEE),
  employeeId: z.string().uuid().optional(),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  role: z.enum(VALID_ROLES).optional(),
  status: z.enum([UserStatus.ACTIVE, UserStatus.INACTIVE]).optional(),
  password: z.string().min(8).max(100).regex(passwordRegex, passwordRuleMessage).optional(),
});

function httpError(message: string, statusCode: number) {
  const err = new Error(message) as Error & { statusCode: number };
  err.statusCode = statusCode;
  return err;
}

export async function listUsers(companyId: string, query: ListUsersQuery) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;

  const where: any = { companyId };

  if (query.role && VALID_ROLES.includes(query.role as UserRole)) {
    where.role = query.role as UserRole;
  }
  if (query.status && (query.status === "ACTIVE" || query.status === "INACTIVE")) {
    where.status = query.status as UserStatus;
  }
  if (query.search) {
    const q = String(query.search).trim();
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
    ];
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        companyId: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
        employee: {
          select: {
            id: true,
            employeeCode: true,
            name: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);

  return {
    users,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

export async function getUserById(companyId: string, id: string) {
  const user = await prisma.user.findFirst({
    where: { id, companyId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      companyId: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
      employee: {
        select: {
          id: true,
          employeeCode: true,
          name: true,
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!user) {
    throw httpError("User not found", 404);
  }

  return user;
}

export async function createUser(
  companyId: string,
  rawPayload: CreateUserPayload,
  adminUser?: { id: string; name: string; email: string; role: string }
) {
  const payload = createUserSchema.parse(rawPayload);

  // OWNER can create any permitted company role; HR_ADMIN may provision only operational roles
  if (adminUser) {
    if (adminUser.role === UserRole.HR_ADMIN) {
      const hrAllowedRoles: UserRole[] = [
        UserRole.EMPLOYEE,
        UserRole.SUPERVISOR,
        UserRole.DEPARTMENT_MANAGER,
      ];
      if (!hrAllowedRoles.includes(payload.role)) {
        throw httpError(
          "Forbidden: HR Admin can only provision EMPLOYEE, SUPERVISOR, or DEPARTMENT_MANAGER accounts.",
          403
        );
      }
    } else if (adminUser.role !== UserRole.OWNER) {
      throw httpError("Forbidden: You are not authorized to provision user accounts.", 403);
    }
  }

  const existing = await prisma.user.findUnique({
    where: { email: payload.email },
  });
  if (existing) {
    throw httpError("A user with this email address already exists.", 409);
  }

  // Validate linked employee belongs to the same company if provided
  if (payload.employeeId) {
    const targetEmp = await prisma.employee.findFirst({
      where: { id: payload.employeeId, companyId },
      select: { id: true, userId: true },
    });
    if (!targetEmp) {
      throw httpError("Employee not found in this company.", 404);
    }
    if (targetEmp.userId) {
      throw httpError("This employee profile is already linked to another user account.", 409);
    }
  }

  const passwordHash = await hashPassword(payload.password);

  const roleRecord = await prisma.role.findUnique({
    where: { code: payload.role },
    select: { id: true },
  });

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        companyId,
        name: payload.name,
        email: payload.email,
        passwordHash,
        role: payload.role,
        roleId: roleRecord?.id ?? null,
        status: UserStatus.ACTIVE,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        companyId: true,
        createdAt: true,
      },
    });

    if (payload.employeeId) {
      await tx.employee.update({
        where: { id: payload.employeeId },
        data: { userId: created.id, role: payload.role },
      });
    }

    return created;
  });

  if (adminUser) {
    await logAudit({
      companyId,
      userId: adminUser.id,
      userName: adminUser.name,
      userEmail: adminUser.email,
      userRole: adminUser.role,
      action: "CREATE",
      module: "USER",
      recordId: user.id,
      description: `Created user account "${user.name}" (${user.email}) with role ${user.role}`,
      details: { role: user.role, email: user.email, employeeId: payload.employeeId || null },
    });
  }

  return user;
}

export async function updateUser(
  companyId: string,
  id: string,
  rawPayload: UpdateUserPayload,
  adminUser?: { id: string; name: string; email: string; role: string }
) {
  const payload = updateUserSchema.parse(rawPayload);

  const targetUser = await prisma.user.findFirst({
    where: { id, companyId },
  });

  if (!targetUser) {
    throw httpError("User not found", 404);
  }

  // Strictly prevent any user from changing their own role
  if (adminUser && adminUser.id === targetUser.id && payload.role && payload.role !== targetUser.role) {
    throw httpError("Forbidden: Users are strictly prohibited from changing their own role.", 403);
  }

  // Prevent self-deactivation
  if (adminUser && adminUser.id === targetUser.id && payload.status === UserStatus.INACTIVE) {
    throw httpError("Operation blocked: You cannot deactivate your own active session account.", 400);
  }

  // Non-OWNER cannot modify OWNER or assign OWNER role (defense-in-depth)
  if (adminUser && adminUser.role !== UserRole.OWNER) {
    if (targetUser.role === UserRole.OWNER || payload.role === UserRole.OWNER) {
      throw httpError("Forbidden: Only an Owner can manage Owner privileges.", 403);
    }
  }

  // Safety check: Prevent demoting or deactivating the last active OWNER
  if (targetUser.role === UserRole.OWNER) {
    if (
      (payload.role && payload.role !== UserRole.OWNER) ||
      payload.status === UserStatus.INACTIVE
    ) {
      const activeOwnerCount = await prisma.user.count({
        where: {
          companyId,
          role: UserRole.OWNER,
          status: UserStatus.ACTIVE,
        },
      });

      if (activeOwnerCount <= 1) {
        throw httpError(
          "Operation blocked: Cannot modify or deactivate the organization's sole active OWNER account.",
          400
        );
      }
    }
  }

  const updateData: any = {};
  if (payload.name) updateData.name = payload.name;
  if (payload.email && payload.email !== targetUser.email) {
    const emailTaken = await prisma.user.findUnique({
      where: { email: payload.email },
    });
    if (emailTaken) {
      throw httpError("The specified email address is already registered to another user.", 409);
    }
    updateData.email = payload.email;
  }

  const roleChanged = Boolean(payload.role && payload.role !== targetUser.role);
  if (payload.role) {
    updateData.role = payload.role;
    const roleRecord = await prisma.role.findUnique({
      where: { code: payload.role },
      select: { id: true },
    });
    if (roleRecord) {
      updateData.roleId = roleRecord.id;
    }
  }

  if (payload.status) updateData.status = payload.status;
  if (payload.password) {
    updateData.passwordHash = await hashPassword(payload.password);
    updateData.passwordChangedAt = new Date();
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        updatedAt: true,
      },
    });

    if (roleChanged && payload.role) {
      await tx.employee.updateMany({
        where: { userId: id, companyId },
        data: { role: payload.role },
      });
    }

    // Revoke active refresh tokens if deactivated or password reset
    if (payload.status === UserStatus.INACTIVE || payload.password) {
      await tx.refreshToken.updateMany({
        where: { userId: id, revoked: false },
        data: { revoked: true, revokedAt: new Date() },
      });
    }

    return saved;
  });

  if (adminUser) {
    await logAudit({
      companyId,
      userId: adminUser.id,
      userName: adminUser.name,
      userEmail: adminUser.email,
      userRole: adminUser.role,
      action: roleChanged ? "ROLE_CHANGE" : payload.status ? "STATUS_CHANGE" : "UPDATE",
      module: "USER",
      recordId: updated.id,
      description: roleChanged
        ? `Changed role for "${updated.name}" from ${targetUser.role} to ${updated.role}`
        : `Updated user "${updated.name}" (${updated.email})`,
      details: {
        before: { role: targetUser.role, status: targetUser.status },
        after: { role: updated.role, status: updated.status },
        changedFields: Object.keys(updateData).filter((k) => k !== "passwordHash"),
      },
    });
  }

  return updated;
}

export async function updateUserStatus(
  companyId: string,
  id: string,
  status: UserStatus,
  adminUser?: { id: string; name: string; email: string; role: string }
) {
  if (status !== UserStatus.ACTIVE && status !== UserStatus.INACTIVE) {
    throw httpError("Invalid status value. Expected ACTIVE or INACTIVE.", 400);
  }
  return updateUser(companyId, id, { status }, adminUser);
}

export async function resetUserAccess(
  companyId: string,
  id: string,
  rawBody: { temporaryPassword?: string },
  adminUser: { id: string; name: string; email: string; role: string }
) {
  const schema = z.object({
    temporaryPassword: z
      .string()
      .min(8)
      .max(100)
      .regex(passwordRegex, passwordRuleMessage),
  });
  const parsed = schema.parse(rawBody);

  const targetUser = await prisma.user.findFirst({
    where: { id, companyId },
  });
  if (!targetUser) {
    throw httpError("User not found", 404);
  }

  const passwordHash = await hashPassword(parsed.temporaryPassword);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: targetUser.id },
      data: {
        passwordHash,
        passwordChangedAt: now,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    await tx.refreshToken.updateMany({
      where: { userId: targetUser.id, revoked: false },
      data: { revoked: true, revokedAt: now },
    });
  });

  await logAudit({
    companyId,
    userId: adminUser.id,
    userName: adminUser.name,
    userEmail: adminUser.email,
    userRole: adminUser.role,
    action: "USER_ACCESS_RESET",
    module: "USER",
    recordId: targetUser.id,
    description: `Reset password & revoked active sessions for "${targetUser.email}"`,
  });

  return { userId: targetUser.id, email: targetUser.email, sessionsRevoked: true };
}
