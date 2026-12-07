import prisma from "../lib/prisma.js";
import { EmploymentStatus, UserStatus } from "../generated/prisma/client.js";
import type {
  CreateShiftAssignmentInput,
  UpdateShiftAssignmentInput,
  ListShiftAssignmentsQuery,
} from "./shiftAssignment.validation.js";
import {
  type ScopeContext,
  getScopedEmployeeIdFilter,
  canAccessEmployeeRecord,
} from "../permissions/scope.js";

function httpError(message: string, statusCode: number, code?: string) {
  const err = new Error(message) as Error & { statusCode: number; code?: string };
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
}

export class ShiftAssignmentService {
  /**
   * List shift assignments for a company, scoped to user's organizational permissions.
   */
  static async listAssignments(
    companyId: string,
    query: ListShiftAssignmentsQuery,
    scopeCtx: ScopeContext
  ) {
    const allowedIds = await getScopedEmployeeIdFilter(scopeCtx, { includeSelf: true });

    if (query.employeeId && allowedIds !== null && !allowedIds.includes(query.employeeId)) {
      throw httpError(
        "Forbidden: You are not authorized to view shift assignments for this employee.",
        403,
        "FORBIDDEN"
      );
    }

    const where: Record<string, unknown> = { companyId };
    if (query.employeeId) {
      where.employeeId = query.employeeId;
    } else if (allowedIds !== null) {
      where.employeeId = { in: allowedIds };
    }
    if (query.shiftId) where.shiftId = query.shiftId;

    return prisma.shiftAssignment.findMany({
      where,
      orderBy: { effectiveFrom: "desc" },
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            employeeCode: true,
            email: true,
            department: { select: { id: true, name: true } },
          },
        },
        shift: true,
        assignedBy: { select: { id: true, name: true } },
      },
    });
  }

  /**
   * Get an employee's active shift assignment.
   */
  static async getEmployeeCurrentShift(companyId: string, employeeId: string) {
    const now = new Date();

    return prisma.shiftAssignment.findFirst({
      where: {
        companyId,
        employeeId,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
      },
      include: {
        shift: true,
      },
      orderBy: { effectiveFrom: "desc" },
    });
  }

  /**
   * Assign an employee to a shift with scope check, conflict validation, and transaction safety.
   */
  static async createAssignment(
    companyId: string,
    input: CreateShiftAssignmentInput,
    assignedByUserId: string,
    scopeCtx: ScopeContext
  ) {
    const employee = await prisma.employee.findFirst({
      where: { id: input.employeeId, companyId },
    });

    if (!employee) {
      throw httpError("Employee not found in company.", 404, "NOT_FOUND");
    }

    if (scopeCtx.scope !== "COMPANY") {
      const allowed = await canAccessEmployeeRecord(scopeCtx, input.employeeId);
      if (!allowed) {
        throw httpError(
          "Forbidden: You can only assign shifts to employees within your authorized scope.",
          403,
          "FORBIDDEN"
        );
      }
    }

    if (employee.status !== EmploymentStatus.ACTIVE) {
      throw httpError("Cannot assign shift to an inactive employee.", 409, "CONFLICT");
    }

    const shift = await prisma.shift.findFirst({
      where: { id: input.shiftId, companyId },
    });

    if (!shift) {
      throw httpError("Shift not found in company.", 404, "NOT_FOUND");
    }

    if (shift.status !== UserStatus.ACTIVE) {
      throw httpError("Cannot assign employee to an inactive shift.", 409, "CONFLICT");
    }

    const effectiveFromDate = new Date(input.effectiveFrom);
    const effectiveToDate = input.effectiveTo ? new Date(input.effectiveTo) : null;

    if (effectiveToDate && effectiveToDate < effectiveFromDate) {
      throw httpError("effectiveTo date cannot be earlier than effectiveFrom date.", 400);
    }

    const existingAssignments = await prisma.shiftAssignment.findMany({
      where: {
        companyId,
        employeeId: input.employeeId,
      },
    });

    for (const existing of existingAssignments) {
      const exStart = existing.effectiveFrom;
      const exEnd = existing.effectiveTo;
      const overlaps =
        (exEnd === null || exEnd >= effectiveFromDate) &&
        (effectiveToDate === null || exStart <= effectiveToDate);

      if (overlaps) {
        throw httpError("Employee already has an overlapping active shift assignment.", 409, "CONFLICT");
      }
    }

    return prisma.shiftAssignment.create({
      data: {
        companyId,
        employeeId: input.employeeId,
        shiftId: input.shiftId,
        effectiveFrom: effectiveFromDate,
        effectiveTo: effectiveToDate,
        assignedById: assignedByUserId,
      },
      include: {
        employee: {
          select: { id: true, name: true, employeeCode: true },
        },
        shift: true,
      },
    });
  }

  /**
   * Update shift assignment effective dates with scope check.
   */
  static async updateAssignment(
    companyId: string,
    assignmentId: string,
    input: UpdateShiftAssignmentInput,
    scopeCtx: ScopeContext
  ) {
    const existing = await prisma.shiftAssignment.findFirst({
      where: { id: assignmentId, companyId },
    });

    if (!existing) {
      throw httpError("Shift assignment not found.", 404, "NOT_FOUND");
    }

    if (scopeCtx.scope !== "COMPANY") {
      const allowed = await canAccessEmployeeRecord(scopeCtx, existing.employeeId);
      if (!allowed) {
        throw httpError(
          "Forbidden: You can only modify shift assignments within your authorized scope.",
          403,
          "FORBIDDEN"
        );
      }
    }

    const effectiveToDate =
      input.effectiveTo !== undefined
        ? input.effectiveTo
          ? new Date(input.effectiveTo)
          : null
        : existing.effectiveTo;

    if (effectiveToDate && effectiveToDate < existing.effectiveFrom) {
      throw httpError("effectiveTo date cannot be earlier than effectiveFrom date.", 400);
    }

    return prisma.shiftAssignment.update({
      where: { id: assignmentId },
      data: { effectiveTo: effectiveToDate },
      include: { shift: true, employee: true },
    });
  }
}
