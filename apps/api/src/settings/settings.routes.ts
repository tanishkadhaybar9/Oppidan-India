import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { requirePermission } from "../middleware/authorize.js";
import { Permission } from "../permissions/permissions.js";
import * as settingsController from "./settings.controller.js";

const router = Router();

router.use(authenticate);

// Safe locale/working-hours preferences for authenticated employees (timezone, dateFormat, workingDays)
router.get("/locale", settingsController.getLocaleSettings);

// Full company settings & policies (OWNER & HR_ADMIN view only)
router.get(
  "/",
  requirePermission(Permission.COMPANY_SETTINGS_READ),
  settingsController.getAllSettings
);

router.get(
  "/policies",
  requirePermission(Permission.COMPANY_POLICIES_READ),
  settingsController.getPolicies
);

router.patch(
  "/policies",
  requirePermission(Permission.COMPANY_POLICIES_MANAGE),
  settingsController.updatePolicies
);

// Update company settings (OWNER only via COMPANY_SETTINGS_MANAGE)
router.patch(
  "/organization",
  requirePermission(Permission.COMPANY_SETTINGS_MANAGE),
  settingsController.updateOrganizationProfile
);

router.patch(
  "/working-hours",
  requirePermission(Permission.COMPANY_SETTINGS_MANAGE),
  settingsController.updateWorkingHours
);

router.patch(
  "/attendance",
  requirePermission(Permission.COMPANY_SETTINGS_MANAGE),
  settingsController.updateAttendanceSettings
);

router.patch(
  "/leave",
  requirePermission(Permission.COMPANY_SETTINGS_MANAGE),
  settingsController.updateLeaveSettings
);

router.patch(
  "/preferences",
  requirePermission(Permission.COMPANY_SETTINGS_MANAGE),
  settingsController.updateSystemPreferences
);

export default router;
