import { prisma } from "../lib/prisma.js";
import { UserRole } from "../generated/prisma/client.js";
import { getRoleScope, type ResourceScope } from "./permissions.js";

export interface ScopeContext {
  userId: string;
  companyId: string;
  role: UserRole;
  scope: ResourceScope;
  employeeId: string | null;
  primaryDepartmentId: string | null;
  managedDepartmentIds: string[];
  supervisedEmployeeIds: string[];
}

/**
 * Resolves the authoritative organizational scope for the authenticated user
 * purely from server-side database relationships (never from client input).
 */
export async function resolveScopeContext(user: {
  id: string;
  companyId: string;
  role: UserRole;
}): Promise<ScopeContext> {
  const scope = getRoleScope(user.role);

  const employee = await prisma.employee.findFirst({
    where: { userId: user.id, companyId: user.companyId },
    select: {
      id: true,
      departmentId: true,
      managedDepartments: {
        where: { companyId: user.companyId },
        select: { id: true },
      },
      departmentMemberships: {
        where: { companyId: user.companyId, role: "MANAGER" },
        select: { departmentId: true },
      },
      subordinates: {
        where: { companyId: user.companyId },
        select: { id: true },
      },
    },
  });

  const employeeId = employee?.id ?? null;
  const primaryDepartmentId = employee?.departmentId ?? null;

  const deptSet = new Set<string>();
  if (employee) {
    for (const d of employee.managedDepartments) {
      deptSet.add(d.id);
    }
    for (const m of employee.departmentMemberships) {
      deptSet.add(m.departmentId);
    }
    if (deptSet.size === 0 && employee.departmentId && user.role === UserRole.DEPARTMENT_MANAGER) {
      deptSet.add(employee.departmentId);
    }
  }

  const supervisedEmployeeIds = employee ? employee.subordinates.map((s) => s.id) : [];

  return {
    userId: user.id,
    companyId: user.companyId,
    role: user.role,
    scope,
    employeeId,
    primaryDepartmentId,
    managedDepartmentIds: Array.from(deptSet),
    supervisedEmployeeIds,
  };
}

/**
 * Returns a Prisma-compatible employee ID filter or null if company-wide access is permitted.
 * Never returns null for non-company roles (returns [] if user has no linked scope).
 */
export async function getScopedEmployeeIdFilter(
  ctx: ScopeContext,
  options: { includeSelf?: boolean } = {}
): Promise<string[] | null> {
  const { includeSelf = true } = options;

  if (ctx.scope === "COMPANY") {
    return null; // All employees in ctx.companyId
  }

  if (ctx.scope === "DEPARTMENT") {
    if (ctx.managedDepartmentIds.length === 0) {
      return includeSelf && ctx.employeeId ? [ctx.employeeId] : [];
    }

    const deptEmployees = await prisma.employee.findMany({
      where: {
        companyId: ctx.companyId,
        OR: [
          { departmentId: { in: ctx.managedDepartmentIds } },
          {
            departmentMemberships: {
              some: {
                companyId: ctx.companyId,
                departmentId: { in: ctx.managedDepartmentIds },
              },
            },
          },
        ],
      },
      select: { id: true },
    });

    const ids = new Set(deptEmployees.map((e) => e.id));
    if (includeSelf && ctx.employeeId) {
      ids.add(ctx.employeeId);
    } else if (!includeSelf && ctx.employeeId) {
      ids.delete(ctx.employeeId);
    }
    return Array.from(ids);
  }

  if (ctx.scope === "SUPERVISED") {
    const ids = new Set(ctx.supervisedEmployeeIds);
    if (includeSelf && ctx.employeeId) {
      ids.add(ctx.employeeId);
    }
    return Array.from(ids);
  }

  // OWN
  return ctx.employeeId ? [ctx.employeeId] : [];
}

/**
 * Checks whether the scoped user is permitted to access a specific employee record
 * within the same company.
 */
export async function canAccessEmployeeRecord(
  ctx: ScopeContext,
  targetEmployeeId: string
): Promise<boolean> {
  const target = await prisma.employee.findFirst({
    where: { id: targetEmployeeId, companyId: ctx.companyId },
    select: {
      id: true,
      departmentId: true,
      supervisorId: true,
      departmentMemberships: {
        where: { companyId: ctx.companyId },
        select: { departmentId: true },
      },
    },
  });

  if (!target) return false;

  if (ctx.scope === "COMPANY") return true;
  if (ctx.employeeId && target.id === ctx.employeeId) return true;

  if (ctx.scope === "SUPERVISED") {
    return !!ctx.employeeId && target.supervisorId === ctx.employeeId;
  }

  if (ctx.scope === "DEPARTMENT") {
    if (ctx.managedDepartmentIds.length === 0) return false;
    if (target.departmentId && ctx.managedDepartmentIds.includes(target.departmentId)) {
      return true;
    }
    return target.departmentMemberships.some((m) =>
      ctx.managedDepartmentIds.includes(m.departmentId)
    );
  }

  return false;
}

/**
 * Checks whether the scoped user can access a given department ID within the same company.
 */
export async function canAccessDepartmentRecord(
  ctx: ScopeContext,
  departmentId: string
): Promise<boolean> {
  const dept = await prisma.department.findFirst({
    where: { id: departmentId, companyId: ctx.companyId },
    select: { id: true, managerId: true },
  });

  if (!dept) return false;
  if (ctx.scope === "COMPANY") return true;
  if (ctx.scope === "DEPARTMENT") {
    return (
      ctx.managedDepartmentIds.includes(dept.id) ||
      (!!ctx.employeeId && dept.managerId === ctx.employeeId)
    );
  }
  return false;
}
