import { UserRole } from "../generated/prisma/client.js";

export enum Permission {
  // Company & Policies
  COMPANY_SETTINGS_READ = "company:settings:read",
  COMPANY_SETTINGS_MANAGE = "company:settings:manage",
  COMPANY_POLICIES_READ = "company:policies:read",
  COMPANY_POLICIES_MANAGE = "company:policies:manage",

  // Users & Roles
  USER_READ = "user:read",
  USER_MANAGE = "user:manage",
  USER_PROVISION_OPERATIONAL = "user:provision:operational",
  USER_ROLE_MANAGE = "user:role:manage",
  ROLE_READ = "role:read",

  // Employees
  EMPLOYEE_CREATE = "employee:create",
  EMPLOYEE_READ = "employee:read",
  EMPLOYEE_READ_OWN = "employee:read:own",
  EMPLOYEE_UPDATE = "employee:update",
  EMPLOYEE_UPDATE_OWN = "employee:update:own",
  EMPLOYEE_DEACTIVATE = "employee:deactivate",
  EMPLOYEE_HISTORY_READ = "employee:history:read",

  // Departments & Designations
  DEPARTMENT_CREATE = "department:create",
  DEPARTMENT_READ = "department:read",
  DEPARTMENT_UPDATE = "department:update",
  DESIGNATION_CREATE = "designation:create",
  DESIGNATION_READ = "designation:read",
  DESIGNATION_UPDATE = "designation:update",
  SUPERVISOR_MAP = "supervisor:map",

  // Shifts
  SHIFT_CREATE = "shift:create",
  SHIFT_READ = "shift:read",
  SHIFT_UPDATE = "shift:update",
  SHIFT_DEACTIVATE = "shift:deactivate",
  SHIFT_ASSIGN = "shift:assign",

  // Attendance
  ATTENDANCE_CLOCK = "attendance:clock",
  ATTENDANCE_READ_OWN = "attendance:read:own",
  ATTENDANCE_READ_ALL = "attendance:read:all",
  ATTENDANCE_CORRECT = "attendance:correct",
  ATTENDANCE_CORRECTION_REQUEST = "attendance:correction:request",
  ATTENDANCE_CORRECTION_READ = "attendance:correction:read",
  ATTENDANCE_CORRECTION_APPROVE = "attendance:correction:approve",
  ATTENDANCE_REPORT = "attendance:report",
  ATTENDANCE_EXPORT = "attendance:export",

  // Leave Management
  LEAVE_TYPE_MANAGE = "leave:type:manage",
  LEAVE_TYPE_READ = "leave:type:read",
  LEAVE_BALANCE_READ_OWN = "leave:balance:read:own",
  LEAVE_BALANCE_READ_ALL = "leave:balance:read:all",
  LEAVE_BALANCE_MANAGE = "leave:balance:manage",
  LEAVE_REQUEST_CREATE = "leave:request:create",
  LEAVE_REQUEST_READ_OWN = "leave:request:read:own",
  LEAVE_REQUEST_READ_ALL = "leave:request:read:all",
  LEAVE_REQUEST_CANCEL_OWN = "leave:request:cancel:own",
  LEAVE_APPROVE_SUPERVISOR = "leave:approve:supervisor",
  LEAVE_RECOMMEND_MANAGER = "leave:recommend:manager",
  LEAVE_APPROVE_HR = "leave:approve:hr",
  HOLIDAY_MANAGE = "holiday:manage",
  HOLIDAY_READ = "holiday:read",
  NOTIFICATION_READ = "notification:read",
  NOTIFICATION_MANAGE = "notification:manage",

  // Assets & Inventory
  ASSET_CREATE = "asset:create",
  ASSET_READ = "asset:read",
  ASSET_READ_OWN = "asset:read:own",
  ASSET_UPDATE = "asset:update",
  ASSET_DELETE = "asset:delete",
  ASSET_ASSIGN = "asset:assign",
  ASSET_POLICY_MANAGE = "asset:policy:manage",
  ASSET_MAINTENANCE_MANAGE = "asset:maintenance:manage",
  ASSET_MAINTENANCE_READ = "asset:maintenance:read",

  // Task Management
  TASK_CREATE = "task:create",
  TASK_READ = "task:read",
  TASK_READ_OWN = "task:read:own",
  TASK_UPDATE = "task:update",
  TASK_UPDATE_OWN = "task:update:own",
  TASK_DELETE = "task:delete",
  TASK_ASSIGN = "task:assign",
  TASK_REVIEW = "task:review",
  TASK_ANALYTICS_READ = "task:analytics:read",

  // Payroll Management
  SALARY_STRUCTURE_MANAGE = "salary:structure:manage",
  SALARY_STRUCTURE_READ = "salary:structure:read",
  SALARY_STRUCTURE_READ_OWN = "salary:structure:read:own",
  PAYROLL_PROCESS = "payroll:process",
  PAYROLL_DRAFT_MANAGE = "payroll:draft:manage",
  PAYROLL_FINALIZE = "payroll:finalize",
  PAYROLL_READ = "payroll:read",
  PAYROLL_READ_OWN = "payroll:read:own",
  PAYSLIP_READ_OWN = "payslip:read:own",
  PAYSLIP_MANAGE = "payslip:manage",

  // Reports Management
  REPORTS_DASHBOARD_READ = "reports:dashboard:read",
  REPORTS_EMPLOYEE_READ = "reports:employee:read",
  REPORTS_ATTENDANCE_READ = "reports:attendance:read",
  REPORTS_LEAVE_READ = "reports:leave:read",
  REPORTS_ASSET_READ = "reports:asset:read",
  REPORTS_PAYROLL_READ = "reports:payroll:read",
  REPORTS_TASK_READ = "reports:task:read",
  REPORTS_EXPORT = "reports:export",

  // System Administration & Audit
  AUDIT_LOG_READ = "audit:log:read",
  SYSTEM_HEALTH_READ = "system:health:read",
}

export type ResourceScope = "COMPANY" | "DEPARTMENT" | "SUPERVISED" | "OWN";

export const ROLE_METADATA: Record<
  UserRole,
  { name: string; description: string; scope: ResourceScope }
> = {
  [UserRole.OWNER]: {
    name: "Owner / Super Admin",
    description: "Highest-level company administrator with full company-scoped governance.",
    scope: "COMPANY",
  },
  [UserRole.HR_ADMIN]: {
    name: "HR / Admin",
    description: "Manages employees, attendance, leave approvals, and payroll drafts.",
    scope: "COMPANY",
  },
  [UserRole.SUPERVISOR]: {
    name: "Supervisor",
    description: "Monitors assigned employees' attendance, tasks, and asset handovers.",
    scope: "SUPERVISED",
  },
  [UserRole.DEPARTMENT_MANAGER]: {
    name: "Department Manager",
    description: "Manages one assigned department, staffing, tasks, shifts, and leave recommendations.",
    scope: "DEPARTMENT",
  },
  [UserRole.EMPLOYEE]: {
    name: "Employee",
    description: "Self-service access to personal profile, attendance, leave, tasks, assets, and payslips.",
    scope: "OWN",
  },
};

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  [UserRole.OWNER]: [
    // Company, Users, Roles & Policies (Full)
    Permission.COMPANY_SETTINGS_READ,
    Permission.COMPANY_SETTINGS_MANAGE,
    Permission.COMPANY_POLICIES_READ,
    Permission.COMPANY_POLICIES_MANAGE,
    Permission.USER_READ,
    Permission.USER_MANAGE,
    Permission.USER_PROVISION_OPERATIONAL,
    Permission.USER_ROLE_MANAGE,
    Permission.ROLE_READ,

    // Employees, Departments, Designations (All in company)
    Permission.EMPLOYEE_CREATE,
    Permission.EMPLOYEE_READ,
    Permission.EMPLOYEE_READ_OWN,
    Permission.EMPLOYEE_UPDATE,
    Permission.EMPLOYEE_UPDATE_OWN,
    Permission.EMPLOYEE_DEACTIVATE,
    Permission.EMPLOYEE_HISTORY_READ,
    Permission.DEPARTMENT_CREATE,
    Permission.DEPARTMENT_READ,
    Permission.DEPARTMENT_UPDATE,
    Permission.DESIGNATION_CREATE,
    Permission.DESIGNATION_READ,
    Permission.DESIGNATION_UPDATE,
    Permission.SUPERVISOR_MAP,

    // Shifts (All + Policies)
    Permission.SHIFT_CREATE,
    Permission.SHIFT_READ,
    Permission.SHIFT_UPDATE,
    Permission.SHIFT_DEACTIVATE,
    Permission.SHIFT_ASSIGN,

    // Attendance (All + Review corrections)
    Permission.ATTENDANCE_CLOCK,
    Permission.ATTENDANCE_READ_OWN,
    Permission.ATTENDANCE_READ_ALL,
    Permission.ATTENDANCE_CORRECTION_REQUEST,
    Permission.ATTENDANCE_CORRECTION_READ,
    Permission.ATTENDANCE_CORRECTION_APPROVE,
    Permission.ATTENDANCE_REPORT,
    Permission.ATTENDANCE_EXPORT,

    // Leave (Monitor & Review)
    Permission.LEAVE_TYPE_READ,
    Permission.LEAVE_TYPE_MANAGE,
    Permission.LEAVE_BALANCE_READ_OWN,
    Permission.LEAVE_BALANCE_READ_ALL,
    Permission.LEAVE_REQUEST_CREATE,
    Permission.LEAVE_REQUEST_READ_OWN,
    Permission.LEAVE_REQUEST_READ_ALL,
    Permission.LEAVE_REQUEST_CANCEL_OWN,
    Permission.LEAVE_APPROVE_HR,
    Permission.HOLIDAY_READ,
    Permission.HOLIDAY_MANAGE,

    // Notifications
    Permission.NOTIFICATION_READ,
    Permission.NOTIFICATION_MANAGE,

    // Assets (All + Policies)
    Permission.ASSET_CREATE,
    Permission.ASSET_READ,
    Permission.ASSET_READ_OWN,
    Permission.ASSET_UPDATE,
    Permission.ASSET_DELETE,
    Permission.ASSET_ASSIGN,
    Permission.ASSET_POLICY_MANAGE,
    Permission.ASSET_MAINTENANCE_MANAGE,
    Permission.ASSET_MAINTENANCE_READ,

    // Tasks (Company-wide visibility & workload)
    Permission.TASK_CREATE,
    Permission.TASK_READ,
    Permission.TASK_READ_OWN,
    Permission.TASK_UPDATE,
    Permission.TASK_UPDATE_OWN,
    Permission.TASK_DELETE,
    Permission.TASK_ASSIGN,
    Permission.TASK_REVIEW,
    Permission.TASK_ANALYTICS_READ,

    // Payroll (Review & Finalize only — does not alter draft components arbitrarily)
    Permission.SALARY_STRUCTURE_READ,
    Permission.SALARY_STRUCTURE_READ_OWN,
    Permission.PAYROLL_FINALIZE,
    Permission.PAYROLL_READ,
    Permission.PAYROLL_READ_OWN,
    Permission.PAYSLIP_READ_OWN,

    // Reports & Security
    Permission.REPORTS_DASHBOARD_READ,
    Permission.REPORTS_EMPLOYEE_READ,
    Permission.REPORTS_ATTENDANCE_READ,
    Permission.REPORTS_LEAVE_READ,
    Permission.REPORTS_ASSET_READ,
    Permission.REPORTS_PAYROLL_READ,
    Permission.REPORTS_TASK_READ,
    Permission.REPORTS_EXPORT,
    Permission.AUDIT_LOG_READ,
    Permission.SYSTEM_HEALTH_READ,
  ],

  [UserRole.HR_ADMIN]: [
    // Company Policies & Settings (View only; no Company/User/Role management)
    Permission.COMPANY_SETTINGS_READ,
    Permission.COMPANY_POLICIES_READ,

    // Employees, Departments (Read), Designations (Manage)
    Permission.USER_PROVISION_OPERATIONAL,
    Permission.EMPLOYEE_CREATE,
    Permission.EMPLOYEE_READ,
    Permission.EMPLOYEE_READ_OWN,
    Permission.EMPLOYEE_UPDATE,
    Permission.EMPLOYEE_UPDATE_OWN,
    Permission.EMPLOYEE_DEACTIVATE,
    Permission.EMPLOYEE_HISTORY_READ,
    Permission.DEPARTMENT_READ,
    Permission.DESIGNATION_CREATE,
    Permission.DESIGNATION_READ,
    Permission.DESIGNATION_UPDATE,
    Permission.SUPERVISOR_MAP,

    // Shifts (Authorized shift & assignment management)
    Permission.SHIFT_CREATE,
    Permission.SHIFT_READ,
    Permission.SHIFT_UPDATE,
    Permission.SHIFT_DEACTIVATE,
    Permission.SHIFT_ASSIGN,

    // Attendance (All + Approve/Correct)
    Permission.ATTENDANCE_CLOCK,
    Permission.ATTENDANCE_READ_OWN,
    Permission.ATTENDANCE_READ_ALL,
    Permission.ATTENDANCE_CORRECT,
    Permission.ATTENDANCE_CORRECTION_REQUEST,
    Permission.ATTENDANCE_CORRECTION_READ,
    Permission.ATTENDANCE_CORRECTION_APPROVE,
    Permission.ATTENDANCE_REPORT,
    Permission.ATTENDANCE_EXPORT,

    // Leave (Approve + Full configuration)
    Permission.LEAVE_TYPE_MANAGE,
    Permission.LEAVE_TYPE_READ,
    Permission.LEAVE_BALANCE_READ_OWN,
    Permission.LEAVE_BALANCE_READ_ALL,
    Permission.LEAVE_BALANCE_MANAGE,
    Permission.LEAVE_REQUEST_CREATE,
    Permission.LEAVE_REQUEST_READ_OWN,
    Permission.LEAVE_REQUEST_READ_ALL,
    Permission.LEAVE_REQUEST_CANCEL_OWN,
    Permission.LEAVE_APPROVE_HR,
    Permission.HOLIDAY_MANAGE,
    Permission.HOLIDAY_READ,

    // Notifications
    Permission.NOTIFICATION_READ,
    Permission.NOTIFICATION_MANAGE,

    // Assets (View company assets & reports; no assignment/deletion)
    Permission.ASSET_READ,
    Permission.ASSET_READ_OWN,
    Permission.ASSET_MAINTENANCE_READ,

    // Tasks
    Permission.TASK_CREATE,
    Permission.TASK_READ,
    Permission.TASK_READ_OWN,
    Permission.TASK_UPDATE,
    Permission.TASK_UPDATE_OWN,
    Permission.TASK_ASSIGN,
    Permission.TASK_ANALYTICS_READ,

    // Payroll (Manage salary structures & drafts; cannot finalize)
    Permission.SALARY_STRUCTURE_MANAGE,
    Permission.SALARY_STRUCTURE_READ,
    Permission.SALARY_STRUCTURE_READ_OWN,
    Permission.PAYROLL_PROCESS,
    Permission.PAYROLL_DRAFT_MANAGE,
    Permission.PAYROLL_READ,
    Permission.PAYROLL_READ_OWN,
    Permission.PAYSLIP_READ_OWN,
    Permission.PAYSLIP_MANAGE,

    // Reports (HR reports & authorized exports)
    Permission.REPORTS_DASHBOARD_READ,
    Permission.REPORTS_EMPLOYEE_READ,
    Permission.REPORTS_ATTENDANCE_READ,
    Permission.REPORTS_LEAVE_READ,
    Permission.REPORTS_ASSET_READ,
    Permission.REPORTS_PAYROLL_READ,
    Permission.REPORTS_TASK_READ,
    Permission.REPORTS_EXPORT,
  ],

  [UserRole.SUPERVISOR]: [
    // Employees (Assigned supervised scope only)
    Permission.EMPLOYEE_READ,
    Permission.EMPLOYEE_READ_OWN,
    Permission.EMPLOYEE_UPDATE_OWN,

    // Shifts (View assigned shifts)
    Permission.SHIFT_READ,

    // Attendance (Assigned scope)
    Permission.ATTENDANCE_CLOCK,
    Permission.ATTENDANCE_READ_OWN,
    Permission.ATTENDANCE_READ_ALL,
    Permission.ATTENDANCE_CORRECTION_REQUEST,
    Permission.ATTENDANCE_CORRECTION_READ,
    Permission.ATTENDANCE_REPORT,

    // Leave (View assigned & supervisor stage review)
    Permission.LEAVE_TYPE_READ,
    Permission.LEAVE_BALANCE_READ_OWN,
    Permission.LEAVE_BALANCE_READ_ALL,
    Permission.LEAVE_REQUEST_CREATE,
    Permission.LEAVE_REQUEST_READ_OWN,
    Permission.LEAVE_REQUEST_READ_ALL,
    Permission.LEAVE_REQUEST_CANCEL_OWN,
    Permission.LEAVE_APPROVE_SUPERVISOR,
    Permission.HOLIDAY_READ,

    // Notifications
    Permission.NOTIFICATION_READ,

    // Assets (Assigned supervision + authorized handover/return/damaged reporting)
    Permission.ASSET_READ,
    Permission.ASSET_READ_OWN,
    Permission.ASSET_ASSIGN,
    Permission.ASSET_MAINTENANCE_READ,
    Permission.ASSET_MAINTENANCE_MANAGE,

    // Tasks (Assigned team: view, update progress, review/approve completion)
    Permission.TASK_READ,
    Permission.TASK_READ_OWN,
    Permission.TASK_UPDATE,
    Permission.TASK_UPDATE_OWN,
    Permission.TASK_REVIEW,
    Permission.TASK_ANALYTICS_READ,

    // Team Reports (Strictly scoped to supervised team; NO payroll)
    Permission.REPORTS_DASHBOARD_READ,
    Permission.REPORTS_ATTENDANCE_READ,
    Permission.REPORTS_ASSET_READ,
    Permission.REPORTS_TASK_READ,
  ],

  [UserRole.DEPARTMENT_MANAGER]: [
    // Department & Employees (Strictly assigned department)
    Permission.EMPLOYEE_READ,
    Permission.EMPLOYEE_READ_OWN,
    Permission.EMPLOYEE_UPDATE_OWN,
    Permission.DEPARTMENT_READ,

    // Shifts (Department schedule & shift assignment within department)
    Permission.SHIFT_READ,
    Permission.SHIFT_ASSIGN,

    // Attendance (Department scope)
    Permission.ATTENDANCE_CLOCK,
    Permission.ATTENDANCE_READ_OWN,
    Permission.ATTENDANCE_READ_ALL,
    Permission.ATTENDANCE_CORRECTION_REQUEST,
    Permission.ATTENDANCE_CORRECTION_READ,
    Permission.ATTENDANCE_REPORT,

    // Leave (Department view & recommend approval/rejection to HR without changing balances)
    Permission.LEAVE_TYPE_READ,
    Permission.LEAVE_BALANCE_READ_OWN,
    Permission.LEAVE_BALANCE_READ_ALL,
    Permission.LEAVE_REQUEST_CREATE,
    Permission.LEAVE_REQUEST_READ_OWN,
    Permission.LEAVE_REQUEST_READ_ALL,
    Permission.LEAVE_REQUEST_CANCEL_OWN,
    Permission.LEAVE_RECOMMEND_MANAGER,
    Permission.HOLIDAY_READ,

    // Notifications
    Permission.NOTIFICATION_READ,

    // Assets (Department view only)
    Permission.ASSET_READ,
    Permission.ASSET_READ_OWN,
    Permission.ASSET_MAINTENANCE_READ,

    // Tasks (Department scope: create, assign, update, review, analytics)
    Permission.TASK_CREATE,
    Permission.TASK_READ,
    Permission.TASK_READ_OWN,
    Permission.TASK_UPDATE,
    Permission.TASK_UPDATE_OWN,
    Permission.TASK_ASSIGN,
    Permission.TASK_REVIEW,
    Permission.TASK_ANALYTICS_READ,

    // Department Reports (Strictly scoped to department; NO payroll)
    Permission.REPORTS_DASHBOARD_READ,
    Permission.REPORTS_EMPLOYEE_READ,
    Permission.REPORTS_ATTENDANCE_READ,
    Permission.REPORTS_LEAVE_READ,
    Permission.REPORTS_ASSET_READ,
    Permission.REPORTS_TASK_READ,
  ],

  [UserRole.EMPLOYEE]: [
    // Personal Profile (Own only)
    Permission.EMPLOYEE_READ_OWN,
    Permission.EMPLOYEE_UPDATE_OWN,

    // Own Schedule
    Permission.SHIFT_READ,

    // Attendance (Own only)
    Permission.ATTENDANCE_CLOCK,
    Permission.ATTENDANCE_READ_OWN,
    Permission.ATTENDANCE_CORRECTION_REQUEST,

    // Leave (Own only)
    Permission.LEAVE_TYPE_READ,
    Permission.LEAVE_BALANCE_READ_OWN,
    Permission.LEAVE_REQUEST_CREATE,
    Permission.LEAVE_REQUEST_READ_OWN,
    Permission.LEAVE_REQUEST_CANCEL_OWN,
    Permission.HOLIDAY_READ,

    // Notifications
    Permission.NOTIFICATION_READ,

    // Assets (Own allocation only)
    Permission.ASSET_READ_OWN,

    // Tasks (Own assigned tasks only)
    Permission.TASK_READ_OWN,
    Permission.TASK_UPDATE_OWN,

    // Payroll (Own finalized payslips & permitted salary info only)
    Permission.SALARY_STRUCTURE_READ_OWN,
    Permission.PAYROLL_READ_OWN,
    Permission.PAYSLIP_READ_OWN,
  ],
};

export const ROLE_SCOPES: Record<UserRole, ResourceScope> = {
  [UserRole.OWNER]: "COMPANY",
  [UserRole.HR_ADMIN]: "COMPANY",
  [UserRole.DEPARTMENT_MANAGER]: "DEPARTMENT",
  [UserRole.SUPERVISOR]: "SUPERVISED",
  [UserRole.EMPLOYEE]: "OWN",
};

/**
 * Check if a role possesses a specific permission.
 */
export function hasPermission(role: UserRole, permission: Permission): boolean {
  const permissions = ROLE_PERMISSIONS[role];
  return !!permissions && permissions.includes(permission);
}

/**
 * Return the full list of permissions for a role.
 */
export function getPermissionsForRole(role: UserRole): Permission[] {
  return ROLE_PERMISSIONS[role] ? [...ROLE_PERMISSIONS[role]] : [];
}

/**
 * Determine the resource scope for a user role.
 */
export function getRoleScope(role: UserRole): ResourceScope {
  return ROLE_SCOPES[role] || "OWN";
}
