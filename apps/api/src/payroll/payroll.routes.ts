import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { requirePermission, requireAnyPermission } from "../middleware/authorize.js";
import { Permission } from "../permissions/permissions.js";
import { PayrollController } from "./payroll.controller.js";

const router = Router();

router.use(authenticate);

// ─── Dashboard & Analytics ──────────────────────────────────────────────────
router.get(
  "/summary",
  requirePermission(Permission.PAYROLL_READ),
  PayrollController.getSummary
);

router.get(
  "/analytics",
  requirePermission(Permission.PAYROLL_READ),
  PayrollController.getAnalytics
);

// ─── Salary Structures ──────────────────────────────────────────────────────
router.get(
  "/salary-structures",
  requirePermission(Permission.SALARY_STRUCTURE_READ),
  PayrollController.listSalaryStructures
);

router.get(
  "/salary-structures/employee/:employeeId",
  requireAnyPermission(Permission.SALARY_STRUCTURE_READ, Permission.SALARY_STRUCTURE_READ_OWN),
  PayrollController.getSalaryStructureByEmployee
);

router.post(
  "/salary-structures",
  requirePermission(Permission.SALARY_STRUCTURE_MANAGE),
  PayrollController.createSalaryStructure
);

router.patch(
  "/salary-structures/:id",
  requirePermission(Permission.SALARY_STRUCTURE_MANAGE),
  PayrollController.updateSalaryStructure
);

// ─── Payroll Draft Processing & Editing (HR_ADMIN) ──────────────────────────
router.get(
  "/preview",
  requirePermission(Permission.PAYROLL_PROCESS),
  PayrollController.previewPayroll
);

router.post(
  "/process",
  requirePermission(Permission.PAYROLL_PROCESS),
  PayrollController.processPayroll
);

router.patch(
  "/:id/draft",
  requirePermission(Permission.PAYROLL_DRAFT_MANAGE),
  PayrollController.updateDraft
);

// ─── Employee Self-Service ──────────────────────────────────────────────────
router.get(
  "/my",
  requirePermission(Permission.PAYROLL_READ_OWN),
  PayrollController.getMyPayrolls
);

router.get(
  "/payslips/my",
  requirePermission(Permission.PAYSLIP_READ_OWN),
  PayrollController.getMyPayslips
);

// ─── Payroll History, Detail & Finalization ─────────────────────────────────
router.get(
  "/",
  requirePermission(Permission.PAYROLL_READ),
  PayrollController.listPayrolls
);

router.get(
  "/:id",
  requireAnyPermission(Permission.PAYROLL_READ, Permission.PAYROLL_READ_OWN),
  PayrollController.getById
);

router.patch(
  "/:id/status",
  requireAnyPermission(Permission.PAYROLL_DRAFT_MANAGE, Permission.PAYROLL_FINALIZE),
  PayrollController.updateStatus
);

export default router;
