import { prisma } from "../lib/prisma.js";
import { UserStatus } from "../generated/prisma/client.js";
import type { CreateDepartmentInput, UpdateDepartmentInput } from "./department.validation.js";
import type { ScopeContext } from "../permissions/scope.js";

export class DepartmentService {
  /**
   * List departments for a given company, scoped to managed departments for DEPARTMENT_MANAGER.
   */
  static async listDepartments(
    companyId: string,
    status?: UserStatus,
    scopeCtx?: ScopeContext
  ) {
    const where: Record<string, unknown> = { companyId };
    if (status) {
      where.status = status;
    }

    if (scopeCtx && scopeCtx.scope === "DEPARTMENT") {
      where.id = { in: scopeCtx.managedDepartmentIds };
    }

    return prisma.department.findMany({
      where,
      include: {
        manager: {
          select: { id: true, name: true, employeeCode: true, email: true },
        },
        _count: {
          select: { employees: true },
        },
      },
      orderBy: { name: "asc" },
    });
  }

  /**
   * Get a single department by ID with company & department scoping.
   */
  static async getDepartmentById(
    companyId: string,
    departmentId: string,
    scopeCtx?: ScopeContext
  ) {
    const department = await prisma.department.findFirst({
      where: {
        id: departmentId,
        companyId,
      },
      include: {
        manager: {
          select: { id: true, name: true, employeeCode: true, email: true },
        },
        employees: {
          select: {
            id: true,
            name: true,
            email: true,
            employeeCode: true,
            status: true,
          },
        },
      },
    });

    if (!department) {
      const error = new Error("Department not found");
      (error as unknown as { statusCode: number }).statusCode = 404;
      throw error;
    }

    if (scopeCtx && scopeCtx.scope === "DEPARTMENT") {
      const isManaged =
        scopeCtx.managedDepartmentIds.includes(department.id) ||
        (!!scopeCtx.employeeId && department.managerId === scopeCtx.employeeId);
      if (!isManaged) {
        const error = new Error("Forbidden: You are not authorized to access this department.");
        (error as unknown as { statusCode: number }).statusCode = 403;
        throw error;
      }
    }

    return department;
  }

  /**
   * Create a new department with company uniqueness.
   */
  static async createDepartment(companyId: string, input: CreateDepartmentInput) {
    const existing = await prisma.department.findUnique({
      where: {
        companyId_name: {
          companyId,
          name: input.name,
        },
      },
    });

    if (existing) {
      const error = new Error(`Department with name "${input.name}" already exists`);
      (error as unknown as { statusCode: number }).statusCode = 409;
      throw error;
    }

    if (input.managerId) {
      const mgr = await prisma.employee.findFirst({
        where: { id: input.managerId, companyId },
      });
      if (!mgr) {
        const error = new Error("Assigned department manager not found in this company.");
        (error as unknown as { statusCode: number }).statusCode = 404;
        throw error;
      }
    }

    return prisma.department.create({
      data: {
        companyId,
        name: input.name,
        managerId: input.managerId ?? null,
        status: UserStatus.ACTIVE,
      },
      include: {
        manager: { select: { id: true, name: true, employeeCode: true } },
      },
    });
  }

  /**
   * Update an existing department.
   */
  static async updateDepartment(companyId: string, departmentId: string, input: UpdateDepartmentInput) {
    await this.getDepartmentById(companyId, departmentId);

    if (input.name) {
      const duplicate = await prisma.department.findFirst({
        where: {
          companyId,
          name: input.name,
          NOT: { id: departmentId },
        },
      });

      if (duplicate) {
        const error = new Error(`Department with name "${input.name}" already exists`);
        (error as unknown as { statusCode: number }).statusCode = 409;
        throw error;
      }
    }

    if (input.managerId) {
      const mgr = await prisma.employee.findFirst({
        where: { id: input.managerId, companyId },
      });
      if (!mgr) {
        const error = new Error("Assigned department manager not found in this company.");
        (error as unknown as { statusCode: number }).statusCode = 404;
        throw error;
      }
    }

    return prisma.department.update({
      where: { id: departmentId },
      data: {
        ...(input.name && { name: input.name }),
        ...(input.status && { status: input.status }),
        ...(input.managerId !== undefined && { managerId: input.managerId }),
      },
      include: {
        manager: { select: { id: true, name: true, employeeCode: true } },
      },
    });
  }
}
