import prisma from "../lib/prisma.js";
import type {
  CreateEmployeeInput,
  ProvisionEmployeeAccountInput,
  UpdateEmployeeInput,
  UpdateOwnProfileInput,
  ListEmployeesQuery,
} from "./employee.validation.js";
import { EmploymentStatus, UserRole, UserStatus } from "../generated/prisma/client.js";
import {
  type ScopeContext,
  getScopedEmployeeIdFilter,
  canAccessEmployeeRecord,
} from "../permissions/scope.js";
import { logAudit } from "../audit/audit.service.js";
import { resolveEmployeeForUser } from "../utils/resolveEmployee.js";
import { hashPassword } from "../utils/password.js";

const HR_ALLOWED_PROVISION_ROLES: UserRole[] = [
  UserRole.EMPLOYEE,
  UserRole.SUPERVISOR,
  UserRole.DEPARTMENT_MANAGER,
];

function assertCanProvisionRole(actorRole: string, targetRole: UserRole) {
  if (actorRole === UserRole.OWNER) return;
  if (actorRole === UserRole.HR_ADMIN) {
    if (!HR_ALLOWED_PROVISION_ROLES.includes(targetRole)) {
      throw httpError(
        "Forbidden: HR Admin can only provision EMPLOYEE, SUPERVISOR, or DEPARTMENT_MANAGER accounts.",
        403,
        "FORBIDDEN"
      );
    }
    return;
  }
  throw httpError("Forbidden: You are not authorized to provision user accounts.", 403, "FORBIDDEN");
}

function httpError(message: string, statusCode: number, code?: string) {
  const err = new Error(message) as Error & { statusCode: number; code?: string };
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
}

export class EmployeeService {
  /**
   * List employees for a company with role/department/supervision scoping.
   */
  static async listEmployees(
    companyId: string,
    query: ListEmployeesQuery,
    scopeCtx: ScopeContext
  ) {
    const { status, departmentId, designationId, search, page, limit } = query;
    const skip = (page - 1) * limit;

    // Enforce department boundary if manager explicitly requests another department
    if (
      scopeCtx.scope === "DEPARTMENT" &&
      departmentId &&
      !scopeCtx.managedDepartmentIds.includes(departmentId)
    ) {
      throw httpError(
        "Forbidden: You cannot access employees outside your assigned department.",
        403,
        "FORBIDDEN"
      );
    }

    const allowedEmployeeIds = await getScopedEmployeeIdFilter(scopeCtx, { includeSelf: true });

    const where: Record<string, unknown> = { companyId };
    if (allowedEmployeeIds !== null) {
      where.id = { in: allowedEmployeeIds };
    }
    if (status) where.status = status;
    if (departmentId) where.departmentId = departmentId;
    if (designationId) where.designationId = designationId;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { employeeCode: { contains: search, mode: "insensitive" } },
      ];
    }

    const [employees, total] = await Promise.all([
      prisma.employee.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          employeeCode: true,
          name: true,
          email: true,
          phone: true,
          status: true,
          joiningDate: true,
          deactivatedAt: true,
          createdAt: true,
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, name: true } },
          supervisor: { select: { id: true, name: true, employeeCode: true } },
        },
      }),
      prisma.employee.count({ where }),
    ]);

    return {
      employees,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get own employee profile for self-service.
   */
  static async getMyProfile(companyId: string, userId: string) {
    const emp = await resolveEmployeeForUser(companyId, userId);
    return prisma.employee.findFirst({
      where: { id: emp.id, companyId },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        supervisor: { select: { id: true, name: true, employeeCode: true } },
      },
    });
  }

  /**
   * Update only permitted personal contact fields for the authenticated employee.
   */
  static async updateMyProfile(
    companyId: string,
    userId: string,
    input: UpdateOwnProfileInput
  ) {
    const emp = await resolveEmployeeForUser(companyId, userId);

    const updated = await prisma.employee.update({
      where: { id: emp.id },
      data: {
        ...(input.phone !== undefined && { phone: input.phone }),
        ...(input.address !== undefined && { address: input.address }),
        ...(input.emergencyContact !== undefined && {
          emergencyContact: input.emergencyContact,
        }),
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        supervisor: { select: { id: true, name: true, employeeCode: true } },
      },
    });

    await logAudit({
      companyId,
      userId,
      action: "UPDATE",
      module: "EMPLOYEE",
      recordId: updated.id,
      description: `Employee "${updated.name}" updated personal contact details`,
      details: { changedFields: Object.keys(input) },
    });

    return updated;
  }

  /**
   * Get a single employee by ID, strictly scoped to company and role scope.
   */
  static async getEmployeeById(
    companyId: string,
    employeeId: string,
    scopeCtx: ScopeContext
  ) {
    const existsInCompany = await prisma.employee.findFirst({
      where: { id: employeeId, companyId },
      select: { id: true },
    });

    if (!existsInCompany) {
      throw httpError("Employee not found.", 404, "NOT_FOUND");
    }

    const allowed = await canAccessEmployeeRecord(scopeCtx, employeeId);
    if (!allowed) {
      throw httpError(
        "Forbidden: You do not have permission to view this employee profile.",
        403,
        "FORBIDDEN"
      );
    }

    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, companyId },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        supervisor: { select: { id: true, name: true, employeeCode: true } },
        subordinates: { select: { id: true, name: true, employeeCode: true } },
        user:
          scopeCtx.scope === "COMPANY"
            ? {
                select: {
                  id: true,
                  email: true,
                  role: true,
                  status: true,
                },
              }
            : false,
        history:
          scopeCtx.scope === "COMPANY"
            ? {
                orderBy: { effectiveDate: "desc" },
                take: 20,
                select: {
                  id: true,
                  eventType: true,
                  previousValue: true,
                  newValue: true,
                  effectiveDate: true,
                  reason: true,
                  changedBy: { select: { id: true, name: true } },
                },
              }
            : false,
      },
    });

    return employee!;
  }

  /**
   * Create a new employee under a company, validating all foreign keys belong to same company.
   */
  static async createEmployee(
    companyId: string,
    input: CreateEmployeeInput,
    actor: { id: string; name: string; email: string; role: string }
  ) {
    const existing = await prisma.employee.findFirst({
      where: {
        companyId,
        OR: [{ employeeCode: input.employeeCode }, { email: input.email }],
      },
    });

    if (existing) {
      const field = existing.employeeCode === input.employeeCode ? "Employee code" : "Email";
      throw httpError(`${field} already exists in this company.`, 409, "CONFLICT");
    }

    if (input.departmentId) {
      const dept = await prisma.department.findFirst({
        where: { id: input.departmentId, companyId },
      });
      if (!dept) throw httpError("Department not found in this company.", 404, "NOT_FOUND");
    }

    if (input.designationId) {
      const desig = await prisma.designation.findFirst({
        where: { id: input.designationId, companyId },
      });
      if (!desig) throw httpError("Designation not found in this company.", 404, "NOT_FOUND");
    }

    if (input.supervisorId) {
      const sup = await prisma.employee.findFirst({
        where: { id: input.supervisorId, companyId, status: EmploymentStatus.ACTIVE },
      });
      if (!sup) {
        throw httpError("Selected supervisor was not found or is inactive.", 400);
      }
    }

    let existingLinkedUser: { id: string; role: UserRole } | null = null;
    let newAccountHash: string | null = null;
    let newAccountRole: UserRole | null = null;
    let newAccountRoleId: string | null = null;

    if (input.createUserAccount) {
      const requestedRole = (input.accountRole || UserRole.EMPLOYEE) as UserRole;
      assertCanProvisionRole(actor.role, requestedRole);

      const userConflict = await prisma.user.findUnique({
        where: { email: input.email },
        select: { id: true },
      });
      if (userConflict) {
        throw httpError("A login account with this email address already exists.", 409, "CONFLICT");
      }

      newAccountHash = await hashPassword(input.initialPassword!);
      newAccountRole = requestedRole;
      const roleRec = await prisma.role.findUnique({
        where: { code: requestedRole },
        select: { id: true },
      });
      newAccountRoleId = roleRec?.id ?? null;
    } else {
      const candidateUser = await prisma.user.findFirst({
        where: { email: input.email, companyId },
        select: { id: true, role: true },
      });
      if (candidateUser) {
        const alreadyLinked = await prisma.employee.findFirst({
          where: { userId: candidateUser.id, companyId },
          select: { id: true },
        });
        if (!alreadyLinked) {
          existingLinkedUser = candidateUser;
        }
      }
    }

    const employee = await prisma.$transaction(async (tx) => {
      let userIdToLink: string | null = existingLinkedUser?.id ?? null;
      let roleToStore: string = existingLinkedUser?.role
        ? String(existingLinkedUser.role)
        : "EMPLOYEE";

      if (input.createUserAccount && newAccountHash && newAccountRole) {
        const provisionedUser = await tx.user.create({
          data: {
            companyId,
            name: input.name,
            email: input.email,
            passwordHash: newAccountHash,
            role: newAccountRole,
            roleId: newAccountRoleId,
            status: UserStatus.ACTIVE,
          },
          select: { id: true, role: true },
        });
        userIdToLink = provisionedUser.id;
        roleToStore = String(provisionedUser.role);
      }

      const created = await tx.employee.create({
        data: {
          companyId,
          userId: userIdToLink,
          role: roleToStore,
          name: input.name,
          email: input.email,
          employeeCode: input.employeeCode,
          phone: input.phone ?? null,
          address: input.address ?? null,
          emergencyContact: input.emergencyContact ?? null,
          departmentId: input.departmentId ?? null,
          designationId: input.designationId ?? null,
          supervisorId: input.supervisorId ?? null,
          joiningDate: input.joiningDate ? new Date(input.joiningDate) : new Date(),
          status: EmploymentStatus.ACTIVE,
          history: {
            create: {
              companyId,
              eventType: "CREATED",
              newValue: input.name,
              changedById: actor.id,
            },
          },
        },
        include: {
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, name: true } },
          supervisor: { select: { id: true, name: true, employeeCode: true } },
          user: { select: { id: true, email: true, role: true, status: true } },
        },
      });

      if (input.departmentId) {
        await tx.departmentMembership.upsert({
          where: {
            departmentId_employeeId: {
              departmentId: input.departmentId,
              employeeId: created.id,
            },
          },
          update: { isPrimary: true },
          create: {
            companyId,
            departmentId: input.departmentId,
            employeeId: created.id,
            role: "MEMBER",
            isPrimary: true,
          },
        });
      }

      return created;
    });

    await logAudit({
      companyId,
      userId: actor.id,
      userName: actor.name,
      userEmail: actor.email,
      userRole: actor.role,
      action: "CREATE",
      module: "EMPLOYEE",
      recordId: employee.id,
      description: `Created employee "${employee.name}" (${employee.employeeCode})${
        input.createUserAccount ? ` and provisioned ${newAccountRole} login account` : ""
      }`,
      details: {
        employeeCode: employee.employeeCode,
        departmentId: employee.departmentId,
        designationId: employee.designationId,
        provisionedUserAccount: Boolean(input.createUserAccount),
        provisionedRole: newAccountRole,
      },
    });

    return employee;
  }

  /**
   * Provision and link a login account for an existing company employee who has none yet.
   * Ensures 1-to-1 user-employee integrity and enforces HR role limits.
   */
  static async provisionEmployeeAccount(
    companyId: string,
    employeeId: string,
    input: ProvisionEmployeeAccountInput,
    actor: { id: string; name: string; email: string; role: string }
  ) {
    const requestedRole = input.role as UserRole;
    assertCanProvisionRole(actor.role, requestedRole);

    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, companyId },
      select: { id: true, name: true, email: true, userId: true, status: true },
    });

    if (!employee) {
      throw httpError("Employee not found.", 404, "NOT_FOUND");
    }

    if (employee.userId) {
      throw httpError(
        "This employee already has a linked login account.",
        409,
        "CONFLICT"
      );
    }

    if (employee.status === EmploymentStatus.INACTIVE || employee.status === EmploymentStatus.TERMINATED) {
      throw httpError(
        "Cannot provision login access for an inactive or terminated employee.",
        400
      );
    }

    const emailConflict = await prisma.user.findUnique({
      where: { email: employee.email.toLowerCase() },
      select: { id: true },
    });
    if (emailConflict) {
      throw httpError(
        "A user account with this employee's email already exists.",
        409,
        "CONFLICT"
      );
    }

    const passwordHash = await hashPassword(input.initialPassword);
    const roleRec = await prisma.role.findUnique({
      where: { code: requestedRole },
      select: { id: true },
    });

    const updatedEmployee = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          companyId,
          name: employee.name,
          email: employee.email.toLowerCase(),
          passwordHash,
          role: requestedRole,
          roleId: roleRec?.id ?? null,
          status: UserStatus.ACTIVE,
        },
        select: { id: true, role: true },
      });

      return tx.employee.update({
        where: { id: employee.id },
        data: { userId: user.id, role: String(user.role) },
        include: {
          department: { select: { id: true, name: true } },
          designation: { select: { id: true, name: true } },
          supervisor: { select: { id: true, name: true, employeeCode: true } },
          user: { select: { id: true, email: true, role: true, status: true } },
        },
      });
    });

    await logAudit({
      companyId,
      userId: actor.id,
      userName: actor.name,
      userEmail: actor.email,
      userRole: actor.role,
      action: "USER_PROVISIONED",
      module: "USER",
      recordId: updatedEmployee.userId || updatedEmployee.id,
      description: `Provisioned ${requestedRole} login account for employee "${employee.name}" (${employee.email})`,
      details: {
        employeeId: employee.id,
        userId: updatedEmployee.userId,
        role: requestedRole,
      },
    });

    return updatedEmployee;
  }

  /**
   * Update an existing employee's details with cross-company & cycle validation.
   */
  static async updateEmployee(
    companyId: string,
    employeeId: string,
    input: UpdateEmployeeInput,
    actor: { id: string; name: string; email: string; role: string }
  ) {
    const current = await prisma.employee.findFirst({
      where: { id: employeeId, companyId },
    });

    if (!current) {
      throw httpError("Employee not found.", 404, "NOT_FOUND");
    }

    if (input.departmentId) {
      const dept = await prisma.department.findFirst({
        where: { id: input.departmentId, companyId },
      });
      if (!dept) throw httpError("Department not found in this company.", 404, "NOT_FOUND");
    }

    if (input.designationId) {
      const desig = await prisma.designation.findFirst({
        where: { id: input.designationId, companyId },
      });
      if (!desig) throw httpError("Designation not found in this company.", 404, "NOT_FOUND");
    }

    if (input.supervisorId) {
      if (input.supervisorId === employeeId) {
        throw httpError("An employee cannot be assigned as their own supervisor.", 400);
      }

      const sup = await prisma.employee.findFirst({
        where: { id: input.supervisorId, companyId, status: EmploymentStatus.ACTIVE },
      });
      if (!sup) {
        throw httpError("Selected supervisor was not found or is inactive.", 400);
      }

      let currentCheckId: string | null = input.supervisorId;
      const visited = new Set<string>([employeeId]);
      while (currentCheckId) {
        if (visited.has(currentCheckId)) {
          throw httpError(
            "Circular reporting hierarchy detected. An employee cannot report to their own direct or indirect subordinate.",
            400
          );
        }
        visited.add(currentCheckId);
        const nextSup: { supervisorId: string | null } | null = await prisma.employee.findFirst({
          where: { id: currentCheckId, companyId },
          select: { supervisorId: true },
        });
        currentCheckId = nextSup?.supervisorId ?? null;
      }
    }

    const historyEvents: Array<{
      companyId: string;
      eventType: string;
      previousValue?: string;
      newValue?: string;
      changedById: string;
    }> = [];

    if (input.departmentId !== undefined && input.departmentId !== current.departmentId) {
      historyEvents.push({
        companyId,
        eventType: "DEPARTMENT_CHANGE",
        previousValue: current.departmentId ?? undefined,
        newValue: input.departmentId ?? undefined,
        changedById: actor.id,
      });
    }

    if (input.designationId !== undefined && input.designationId !== current.designationId) {
      historyEvents.push({
        companyId,
        eventType: "DESIGNATION_CHANGE",
        previousValue: current.designationId ?? undefined,
        newValue: input.designationId ?? undefined,
        changedById: actor.id,
      });
    }

    if (input.supervisorId !== undefined && input.supervisorId !== current.supervisorId) {
      historyEvents.push({
        companyId,
        eventType: "SUPERVISOR_CHANGE",
        previousValue: current.supervisorId ?? undefined,
        newValue: input.supervisorId ?? undefined,
        changedById: actor.id,
      });
    }

    const updated = await prisma.employee.update({
      where: { id: employeeId },
      data: {
        ...(input.name && { name: input.name }),
        ...(input.email && { email: input.email }),
        ...(input.phone !== undefined && { phone: input.phone }),
        ...(input.address !== undefined && { address: input.address }),
        ...(input.emergencyContact !== undefined && {
          emergencyContact: input.emergencyContact,
        }),
        ...(input.departmentId !== undefined && { departmentId: input.departmentId }),
        ...(input.designationId !== undefined && { designationId: input.designationId }),
        ...(input.supervisorId !== undefined && { supervisorId: input.supervisorId }),
        ...(historyEvents.length > 0 && {
          history: { createMany: { data: historyEvents } },
        }),
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        supervisor: { select: { id: true, name: true, employeeCode: true } },
      },
    });

    if (input.departmentId && input.departmentId !== current.departmentId) {
      await prisma.departmentMembership.upsert({
        where: {
          departmentId_employeeId: {
            departmentId: input.departmentId,
            employeeId,
          },
        },
        update: { isPrimary: true },
        create: {
          companyId,
          departmentId: input.departmentId,
          employeeId,
          role: "MEMBER",
          isPrimary: true,
        },
      });
    }

    await logAudit({
      companyId,
      userId: actor.id,
      userName: actor.name,
      userEmail: actor.email,
      userRole: actor.role,
      action: "UPDATE",
      module: "EMPLOYEE",
      recordId: updated.id,
      description: `Updated employee record "${updated.name}" (${updated.employeeCode})`,
      details: {
        before: {
          departmentId: current.departmentId,
          designationId: current.designationId,
          supervisorId: current.supervisorId,
        },
        after: {
          departmentId: updated.departmentId,
          designationId: updated.designationId,
          supervisorId: updated.supervisorId,
        },
      },
    });

    return updated;
  }

  /**
   * Deactivate an employee while preserving historical records.
   */
  static async deactivateEmployee(
    companyId: string,
    employeeId: string,
    reason: string | undefined,
    actor: { id: string; name: string; email: string; role: string }
  ) {
    const current = await prisma.employee.findFirst({
      where: { id: employeeId, companyId },
    });

    if (!current) {
      throw httpError("Employee not found.", 404, "NOT_FOUND");
    }

    if (current.status === EmploymentStatus.INACTIVE) {
      throw httpError("Employee is already inactive.", 409, "CONFLICT");
    }

    const updated = await prisma.employee.update({
      where: { id: employeeId },
      data: {
        status: EmploymentStatus.INACTIVE,
        deactivatedAt: new Date(),
        history: {
          create: {
            companyId,
            eventType: "DEACTIVATED",
            previousValue: current.status,
            newValue: EmploymentStatus.INACTIVE,
            reason,
            changedById: actor.id,
          },
        },
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        supervisor: { select: { id: true, name: true, employeeCode: true } },
        subordinates: { select: { id: true, name: true, employeeCode: true } },
        user: { select: { id: true, email: true, role: true, status: true } },
        history: {
          orderBy: { effectiveDate: "desc" },
          take: 20,
          select: {
            id: true,
            eventType: true,
            previousValue: true,
            newValue: true,
            effectiveDate: true,
            reason: true,
            changedBy: { select: { id: true, name: true } },
          },
        },
      },
    });

    await logAudit({
      companyId,
      userId: actor.id,
      userName: actor.name,
      userEmail: actor.email,
      userRole: actor.role,
      action: "DEACTIVATE",
      module: "EMPLOYEE",
      recordId: updated.id,
      description: `Deactivated employee "${updated.name}" (${updated.employeeCode})`,
      details: { reason: reason || null },
    });

    return updated;
  }

  /**
   * Reactivate an inactive employee and preserve audit history.
   */
  static async activateEmployee(
    companyId: string,
    employeeId: string,
    actor: { id: string; name: string; email: string; role: string }
  ) {
    const current = await prisma.employee.findFirst({
      where: { id: employeeId, companyId },
    });

    if (!current) {
      throw httpError("Employee not found.", 404, "NOT_FOUND");
    }

    if (current.status === EmploymentStatus.ACTIVE) {
      throw httpError("Employee is already active.", 409, "CONFLICT");
    }

    const updated = await prisma.employee.update({
      where: { id: employeeId },
      data: {
        status: EmploymentStatus.ACTIVE,
        deactivatedAt: null,
        history: {
          create: {
            companyId,
            eventType: "STATUS_CHANGE",
            previousValue: current.status,
            newValue: EmploymentStatus.ACTIVE,
            reason: "Reactivated employee record",
            changedById: actor.id,
          },
        },
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        supervisor: { select: { id: true, name: true, employeeCode: true } },
        subordinates: { select: { id: true, name: true, employeeCode: true } },
        user: { select: { id: true, email: true, role: true, status: true } },
        history: {
          orderBy: { effectiveDate: "desc" },
          take: 20,
          select: {
            id: true,
            eventType: true,
            previousValue: true,
            newValue: true,
            effectiveDate: true,
            reason: true,
            changedBy: { select: { id: true, name: true } },
          },
        },
      },
    });

    await logAudit({
      companyId,
      userId: actor.id,
      userName: actor.name,
      userEmail: actor.email,
      userRole: actor.role,
      action: "ACTIVATE",
      module: "EMPLOYEE",
      recordId: updated.id,
      description: `Activated employee "${updated.name}" (${updated.employeeCode})`,
    });

    return updated;
  }

  /**
   * Permanently delete an employee record (and non-OWNER linked login if any)
   * within the authenticated company. Protected against self-deletion and Owner removal.
   */
  static async deleteEmployee(
    companyId: string,
    employeeId: string,
    actor: { id: string; name: string; email: string; role: string }
  ) {
    const current = await prisma.employee.findFirst({
      where: { id: employeeId, companyId },
      include: {
        user: { select: { id: true, role: true, email: true } },
      },
    });

    if (!current) {
      throw httpError("Employee not found.", 404, "NOT_FOUND");
    }

    if (current.userId && current.userId === actor.id) {
      throw httpError("You cannot delete your own employee profile.", 400);
    }

    if (current.user?.role === UserRole.OWNER) {
      throw httpError("Forbidden: Cannot delete the company Owner's employee profile.", 403, "FORBIDDEN");
    }

    if (actor.role === UserRole.HR_ADMIN && current.user?.role === UserRole.HR_ADMIN) {
      throw httpError("Forbidden: HR Admin cannot delete another HR Admin account.", 403, "FORBIDDEN");
    }

    await prisma.$transaction(async (tx) => {
      await tx.employee.delete({
        where: { id: employeeId },
      });

      if (current.userId) {
        await tx.user.deleteMany({
          where: { id: current.userId, companyId },
        });
      }
    });

    await logAudit({
      companyId,
      userId: actor.id,
      userName: actor.name,
      userEmail: actor.email,
      userRole: actor.role,
      action: "DELETE",
      module: "EMPLOYEE",
      recordId: employeeId,
      description: `Deleted employee "${current.name}" (${current.employeeCode})`,
      details: {
        employeeCode: current.employeeCode,
        email: current.email,
        deletedLinkedUserId: current.userId || null,
      },
    });

    return { id: employeeId };
  }

  /**
   * Get the employment history for an employee.
   */
  static async getEmployeeHistory(companyId: string, employeeId: string) {
    const exists = await prisma.employee.findFirst({
      where: { id: employeeId, companyId },
      select: { id: true },
    });

    if (!exists) {
      throw httpError("Employee not found.", 404, "NOT_FOUND");
    }

    return prisma.employmentHistory.findMany({
      where: { employeeId, companyId },
      orderBy: { effectiveDate: "desc" },
      include: {
        changedBy: { select: { id: true, name: true } },
      },
    });
  }

  /**
   * Get supervisory hierarchy mapping scoped to caller's authorized scope.
   */
  static async getSupervisorsHierarchy(companyId: string, scopeCtx: ScopeContext) {
    const allowedIds = await getScopedEmployeeIdFilter(scopeCtx, { includeSelf: true });

    const employees = await prisma.employee.findMany({
      where: {
        companyId,
        status: EmploymentStatus.ACTIVE,
        ...(allowedIds !== null && { id: { in: allowedIds } }),
      },
      select: {
        id: true,
        employeeCode: true,
        name: true,
        email: true,
        status: true,
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        supervisorId: true,
        supervisor: { select: { id: true, name: true, employeeCode: true } },
        subordinates: {
          where: {
            status: EmploymentStatus.ACTIVE,
            ...(allowedIds !== null && { id: { in: allowedIds } }),
          },
          select: {
            id: true,
            name: true,
            employeeCode: true,
            email: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { name: "asc" },
    });

    const supervisors = employees.filter((e) => e.subordinates && e.subordinates.length > 0);
    const unassigned = employees.filter((e) => !e.supervisorId);

    return {
      supervisors,
      allEmployees: employees,
      totalSupervisors: supervisors.length,
      totalEmployees: employees.length,
      unassignedCount: unassigned.length,
    };
  }
}
