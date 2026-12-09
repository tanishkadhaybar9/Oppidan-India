import { Router } from "express";
import { EmployeeController } from "./employee.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { requirePermission, requireAnyPermission } from "../middleware/authorize.js";
import { Permission } from "../permissions/permissions.js";

const router = Router();

router.use(authenticate);

// Self-service employee profile
router.get("/me", requirePermission(Permission.EMPLOYEE_READ_OWN), EmployeeController.getMe);
router.patch("/me", requirePermission(Permission.EMPLOYEE_UPDATE_OWN), EmployeeController.updateMe);

// Scoped directory & hierarchy
router.get("/", requirePermission(Permission.EMPLOYEE_READ), EmployeeController.list);
router.get(
  "/supervisors/hierarchy",
  requirePermission(Permission.EMPLOYEE_READ),
  EmployeeController.getHierarchy
);
router.get(
  "/:id",
  requireAnyPermission(Permission.EMPLOYEE_READ, Permission.EMPLOYEE_READ_OWN),
  EmployeeController.getById
);
router.get(
  "/:id/history",
  requirePermission(Permission.EMPLOYEE_HISTORY_READ),
  EmployeeController.getHistory
);

// HR / Owner management mutations
router.post("/", requirePermission(Permission.EMPLOYEE_CREATE), EmployeeController.create);
router.post(
  "/:id/provision-account",
  requireAnyPermission(Permission.USER_MANAGE, Permission.USER_PROVISION_OPERATIONAL),
  EmployeeController.provisionAccount
);
router.patch("/:id", requirePermission(Permission.EMPLOYEE_UPDATE), EmployeeController.update);
router.patch(
  "/:id/deactivate",
  requirePermission(Permission.EMPLOYEE_DEACTIVATE),
  EmployeeController.deactivate
);
router.patch(
  "/:id/activate",
  requirePermission(Permission.EMPLOYEE_DEACTIVATE),
  EmployeeController.activate
);
router.delete(
  "/:id",
  requirePermission(Permission.EMPLOYEE_DEACTIVATE),
  EmployeeController.remove
);

export default router;
