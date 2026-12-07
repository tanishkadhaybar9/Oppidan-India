export type UserRole =
  | "OWNER"
  | "HR_ADMIN"
  | "DEPARTMENT_MANAGER"
  | "SUPERVISOR"
  | "EMPLOYEE";
export type UserStatus = "ACTIVE" | "INACTIVE";

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  companyId: string;
  companyName?: string;
  employeeId?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  scope?: "COMPANY" | "DEPARTMENT" | "SUPERVISED" | "OWN";
  permissions?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface RegisterPayload {
  name: string;
  companyName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  token: string;
  password: string;
  confirmPassword: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface AuthResponseData {
  user: SafeUser;
  accessToken: string;
  csrfToken?: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  errors?: Record<string, string[]>;
}
