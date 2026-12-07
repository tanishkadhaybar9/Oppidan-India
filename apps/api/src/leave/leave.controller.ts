import type { Request, Response, NextFunction } from "express";
import * as svc from "./leave.service.js";
import { prisma } from "../lib/prisma.js";
import { resolveEmployeeForUser } from "../utils/resolveEmployee.js";
import { canAccessEmployeeRecord, getScopedEmployeeIdFilter } from "../permissions/scope.js";
import {
  createLeaveTypeSchema,
  updateLeaveTypeSchema,
  createHolidaySchema,
  updateHolidaySchema,
  allocateBalanceSchema,
  createLeaveRequestSchema,
  reviewLeaveRequestSchema,
  cancelLeaveRequestSchema,
} from "./leave.validation.js";

function paramStr(param: string | string[] | undefined): string {
  if (Array.isArray(param)) return param[0] || "";
  return param || "";
}

// ─── Leave Types ──────────────────────────────────────────────────────────────

export async function listLeaveTypes(req: Request, res: Response, next: NextFunction) {
  try {
    const includeInactive = req.query.includeInactive === "true";
    const data = await svc.listLeaveTypes(req.user!.companyId, includeInactive);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

export async function createLeaveType(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = createLeaveTypeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const data = await svc.createLeaveType(req.user!.companyId, parsed.data);
    res.status(201).json({ success: true, data });
  } catch (e) { next(e); }
}

export async function updateLeaveType(req: Request, res: Response, next: NextFunction) {
  try {
    const id = paramStr(req.params.id);
    const parsed = updateLeaveTypeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const data = await svc.updateLeaveType(req.user!.companyId, id, parsed.data);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// ─── Holidays ─────────────────────────────────────────────────────────────────

export async function listHolidays(req: Request, res: Response, next: NextFunction) {
  try {
    const year = req.query.year ? parseInt(req.query.year as string) : undefined;
    const data = await svc.listHolidays(req.user!.companyId, year);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

export async function createHoliday(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = createHolidaySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const data = await svc.createHoliday(req.user!.companyId, req.user!.id, parsed.data);
    res.status(201).json({ success: true, data });
  } catch (e) { next(e); }
}

export async function updateHoliday(req: Request, res: Response, next: NextFunction) {
  try {
    const id = paramStr(req.params.id);
    const parsed = updateHolidaySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const data = await svc.updateHoliday(req.user!.companyId, id, parsed.data);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

export async function deleteHoliday(req: Request, res: Response, next: NextFunction) {
  try {
    const id = paramStr(req.params.id);
    await svc.deleteHoliday(req.user!.companyId, id);
    res.json({ success: true, message: "Holiday deleted successfully" });
  } catch (e) { next(e); }
}

// ─── Leave Balances ───────────────────────────────────────────────────────────

export async function allocateLeaveBalance(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = allocateBalanceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { periodStart, periodEnd, ...rest } = parsed.data;
    const data = await svc.allocateLeaveBalance(req.user!.companyId, {
      ...rest,
      periodStart: new Date(periodStart),
      periodEnd: new Date(periodEnd),
    });
    res.status(201).json({ success: true, data });
  } catch (e) { next(e); }
}

export async function getMyLeaveBalances(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const employee = await resolveEmployeeForUser(user.companyId, user.id, user);
    const data = await svc.listLeaveBalances(user.companyId, employee.id);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

export async function getEmployeeLeaveBalances(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const targetEmployeeId = paramStr(req.params.employeeId);

    const allowed = await canAccessEmployeeRecord(req.scopeContext!, targetEmployeeId);
    if (!allowed) {
      res.status(403).json({
        success: false,
        message: "Forbidden: You are not authorized to view leave balances for this employee.",
      });
      return;
    }

    const data = await svc.listLeaveBalances(user.companyId, targetEmployeeId);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

export async function listAllBalances(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const scopeCtx = req.scopeContext!;
    const { departmentId, leaveTypeId } = req.query as Record<string, string>;

    if (
      scopeCtx.scope === "DEPARTMENT" &&
      departmentId &&
      !scopeCtx.managedDepartmentIds.includes(departmentId)
    ) {
      res.status(403).json({
        success: false,
        message: "Forbidden: You cannot access leave balances outside your assigned department.",
      });
      return;
    }

    const allowedIds = await getScopedEmployeeIdFilter(scopeCtx, { includeSelf: true });

    const where: Record<string, unknown> = { companyId: user.companyId };
    if (leaveTypeId) where.leaveTypeId = leaveTypeId;
    if (allowedIds !== null) {
      where.employeeId = { in: allowedIds };
    }
    if (departmentId) {
      where.employee = { departmentId };
    }

    const balances = await prisma.leaveBalance.findMany({
      where,
      include: {
        employee: { select: { id: true, name: true, employeeCode: true, department: { select: { id: true, name: true } } } },
        leaveType: { select: { id: true, name: true, code: true, paid: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ success: true, data: balances });
  } catch (e) { next(e); }
}

// ─── Leave Requests ───────────────────────────────────────────────────────────

export async function createLeaveRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = createLeaveRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const user = req.user!;
    const employee = await resolveEmployeeForUser(user.companyId, user.id, user);
    const data = await svc.createLeaveRequest(user.companyId, employee.id, user.id, parsed.data);
    res.status(201).json({ success: true, data });
  } catch (e) { next(e); }
}

export async function getMyLeaveRequests(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const emp = await resolveEmployeeForUser(user.companyId, user.id, user);
    const { status, startDate, endDate, leaveTypeId, page = "1", limit = "20" } = req.query as Record<string, string>;
    const data = await svc.listLeaveRequests(user.companyId, {
      employeeId: emp.id,
      status,
      startDate,
      endDate,
      leaveTypeId,
      page: parseInt(page),
      limit: parseInt(limit),
    });
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

export async function listLeaveRequests(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const scopeCtx = req.scopeContext!;
    const { status, currentStage, startDate, endDate, leaveTypeId, departmentId, page = "1", limit = "20" } = req.query as Record<string, string>;

    if (
      scopeCtx.scope === "DEPARTMENT" &&
      departmentId &&
      !scopeCtx.managedDepartmentIds.includes(departmentId)
    ) {
      res.status(403).json({
        success: false,
        message: "Forbidden: You cannot access leave requests outside your assigned department.",
      });
      return;
    }

    const allowedIds = await getScopedEmployeeIdFilter(scopeCtx, { includeSelf: true });

    const data = await svc.listLeaveRequests(user.companyId, {
      employeeIds: allowedIds === null ? undefined : allowedIds,
      departmentId,
      status,
      currentStage,
      startDate,
      endDate,
      leaveTypeId,
      page: parseInt(page),
      limit: parseInt(limit),
    });
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

export async function getLeaveRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const requestId = paramStr(req.params.id);
    const data = await svc.getLeaveRequest(user.companyId, requestId);

    const allowed = await canAccessEmployeeRecord(req.scopeContext!, data.employee.id);
    if (!allowed) {
      res.status(403).json({
        success: false,
        message: "Forbidden: You are not authorized to view this leave request.",
      });
      return;
    }

    res.json({ success: true, data });
  } catch (e) { next(e); }
}

export async function getApprovalsQueue(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const scopeCtx = req.scopeContext!;
    let currentStage: string | undefined;

    if (user.role === "SUPERVISOR") {
      currentStage = "SUPERVISOR";
    } else if (user.role === "DEPARTMENT_MANAGER") {
      currentStage = "MANAGER";
    } else if (user.role === "HR_ADMIN" || user.role === "OWNER") {
      currentStage = undefined;
    } else {
      res.status(403).json({ success: false, message: "Forbidden: You do not have approval permissions" });
      return;
    }

    const allowedIds = await getScopedEmployeeIdFilter(scopeCtx, { includeSelf: false });

    const { status, page = "1", limit = "50" } = req.query as Record<string, string>;
    const data = await svc.listLeaveRequests(user.companyId, {
      status: status || undefined,
      currentStage,
      employeeIds: allowedIds === null ? undefined : allowedIds,
      page: parseInt(page),
      limit: parseInt(limit),
    });

    res.json({ success: true, data });
  } catch (e) { next(e); }
}

export async function approveLeaveRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const requestId = paramStr(req.params.id);
    const data = await svc.reviewLeaveRequest(
      user.companyId,
      requestId,
      user.id,
      user.role,
      "APPROVE",
      req.body.comments
    );
    res.json({ success: true, message: "Leave request approved successfully", data });
  } catch (e) { next(e); }
}

export async function rejectLeaveRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const requestId = paramStr(req.params.id);
    const rejectionReason = req.body.rejectionReason || req.body.reason;
    if (!rejectionReason) {
      res.status(400).json({ success: false, message: "Rejection reason is required" });
      return;
    }
    const data = await svc.reviewLeaveRequest(
      user.companyId,
      requestId,
      user.id,
      user.role,
      "REJECT",
      req.body.comments,
      rejectionReason
    );
    res.json({ success: true, message: "Leave request rejected", data });
  } catch (e) { next(e); }
}

export async function reviewLeaveRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = reviewLeaveRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const user = req.user!;
    const requestId = paramStr(req.params.id);
    const data = await svc.reviewLeaveRequest(
      user.companyId,
      requestId,
      user.id,
      user.role,
      parsed.data.action,
      parsed.data.comments,
      parsed.data.rejectionReason
    );
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

export async function cancelLeaveRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = cancelLeaveRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const user = req.user!;
    const employee = await prisma.employee.findFirst({
      where: { userId: user.id, companyId: user.companyId },
      select: { id: true },
    });
    const requestId = paramStr(req.params.id);
    const data = await svc.cancelLeaveRequest(
      user.companyId,
      requestId,
      employee?.id ?? "",
      user.id,
      user.role,
      parsed.data.cancellationReason
    );
    res.json({ success: true, message: data.message });
  } catch (e) { next(e); }
}

// ─── Notifications ────────────────────────────────────────────────────────────

export async function listNotifications(req: Request, res: Response, next: NextFunction) {
  try {
    const unreadOnly = req.query.unreadOnly === "true";
    const data = await svc.listNotifications(req.user!.companyId, req.user!.id, unreadOnly);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

export async function getUnreadCount(req: Request, res: Response, next: NextFunction) {
  try {
    const count = await svc.getUnreadNotificationCount(req.user!.companyId, req.user!.id);
    res.json({ success: true, count });
  } catch (e) { next(e); }
}

export async function markNotificationRead(req: Request, res: Response, next: NextFunction) {
  try {
    const id = paramStr(req.params.id);
    const data = await svc.markNotificationRead(req.user!.companyId, req.user!.id, id);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

export async function markAllNotificationsRead(req: Request, res: Response, next: NextFunction) {
  try {
    await svc.markAllNotificationsRead(req.user!.companyId, req.user!.id);
    res.json({ success: true, message: "All notifications marked as read" });
  } catch (e) { next(e); }
}
