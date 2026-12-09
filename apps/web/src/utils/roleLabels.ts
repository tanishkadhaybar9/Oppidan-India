import type { UserRole } from "../types/auth";

export const ROLE_LABELS: Record<UserRole, string> = {
  OWNER: "Owner / Super Admin",
  HR_ADMIN: "HR / Admin",
  DEPARTMENT_MANAGER: "Department Manager",
  SUPERVISOR: "Supervisor",
  EMPLOYEE: "Employee",
};

export function formatRoleLabel(role?: string | null): string {
  if (!role) return ROLE_LABELS.EMPLOYEE;
  return ROLE_LABELS[role as UserRole] || role;
}
