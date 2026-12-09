export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Pioneer ERMS — RBAC, Multi-Tenant & Workforce API",
    version: "2.0.0",
    description:
      "Employee & Resource Management System API with JWT + HttpOnly Refresh Token authentication, CSRF protection, centralized RBAC permissions, multi-tenant company isolation, and department/supervision scope enforcement.",
  },
  servers: [
    { url: "http://localhost:5000", description: "Local Development" },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
      csrfToken: {
        type: "apiKey",
        in: "header",
        name: "X-CSRF-Token",
      },
    },
    schemas: {
      UserRole: {
        type: "string",
        enum: ["OWNER", "HR_ADMIN", "SUPERVISOR", "DEPARTMENT_MANAGER", "EMPLOYEE"],
      },
      ErrorResponse: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          message: { type: "string" },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/api/auth/login": {
      post: {
        tags: ["Authentication"],
        summary: "Authenticate with email and password",
        security: [],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Authenticated successfully; sets HttpOnly refreshToken and csrfToken cookies" },
          "401": { description: "Invalid credentials" },
          "403": { description: "Account inactive" },
          "429": { description: "Rate limited or temporarily locked" },
        },
      },
    },
    "/api/auth/register": {
      post: {
        tags: ["Authentication"],
        summary: "Register a new company workspace and bootstrap its initial OWNER",
        security: [],
        responses: {
          "201": { description: "Company and initial OWNER created; session cookies issued" },
          "400": { description: "Validation failed or unexpected fields supplied" },
          "403": { description: "Client attempted role or companyId manipulation" },
          "409": { description: "Email or company workspace already exists" },
          "429": { description: "Registration rate limited" },
        },
      },
    },
    "/api/auth/forgot-password": {
      post: {
        tags: ["Authentication"],
        summary: "Request a single-use password reset token",
        security: [],
        responses: { "200": { description: "Generic confirmation response" } },
      },
    },
    "/api/auth/reset-password": {
      post: {
        tags: ["Authentication"],
        summary: "Complete password reset and revoke all active sessions",
        security: [],
        responses: {
          "200": { description: "Password reset completed" },
          "400": { description: "Invalid or expired reset token" },
        },
      },
    },
    "/api/auth/change-password": {
      post: {
        tags: ["Authentication"],
        summary: "Change authenticated user password and revoke existing sessions",
        responses: {
          "200": { description: "Password changed" },
          "401": { description: "Unauthenticated or wrong current password" },
        },
      },
    },
    "/api/auth/refresh": {
      post: {
        tags: ["Authentication"],
        summary: "Rotate refresh token and issue a fresh access token",
        responses: {
          "200": { description: "Session refreshed" },
          "401": { description: "Invalid or expired refresh token" },
        },
      },
    },
    "/api/auth/logout": {
      post: {
        tags: ["Authentication"],
        summary: "Revoke refresh token and clear session cookies",
        responses: { "200": { description: "Logged out" } },
      },
    },
    "/api/auth/me": {
      get: {
        tags: ["Authentication"],
        summary: "Get current authenticated user, role, scope, and permissions",
        responses: {
          "200": { description: "Authoritative user profile and permissions" },
          "401": { description: "Unauthorized" },
        },
      },
    },
    "/api/users": {
      get: {
        tags: ["Users & Roles"],
        summary: "List company users (OWNER only)",
        responses: { "200": { description: "Paginated users" }, "403": { description: "Forbidden" } },
      },
      post: {
        tags: ["Users & Roles"],
        summary: "Create a company user and assign role (OWNER only)",
        responses: { "201": { description: "User created" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/users/{id}": {
      patch: {
        tags: ["Users & Roles"],
        summary: "Update user role, status, or details (OWNER only; self-role-change blocked)",
        responses: { "200": { description: "Updated" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/users/{id}/reset-access": {
      post: {
        tags: ["Users & Roles"],
        summary: "Admin reset user password and revoke active sessions (OWNER only)",
        responses: { "200": { description: "Access reset" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/users/roles/matrix": {
      get: {
        tags: ["Users & Roles"],
        summary: "View centralized RBAC permission matrix (OWNER only)",
        responses: { "200": { description: "Permission matrix" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/employees/me": {
      get: {
        tags: ["Employees"],
        summary: "View own employee profile",
        responses: { "200": { description: "Own employee profile" } },
      },
      patch: {
        tags: ["Employees"],
        summary: "Update permitted personal contact details (phone, address, emergencyContact)",
        responses: { "200": { description: "Contact details updated" } },
      },
    },
    "/api/employees": {
      get: {
        tags: ["Employees"],
        summary: "List employees scoped by role (Company / Department / Supervised; denied for EMPLOYEE)",
        responses: { "200": { description: "Scoped employees" }, "403": { description: "Forbidden" } },
      },
      post: {
        tags: ["Employees"],
        summary: "Create employee record (OWNER, HR_ADMIN)",
        responses: { "201": { description: "Employee created" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/employees/{id}": {
      get: {
        tags: ["Employees"],
        summary: "Get employee profile within company and role scope",
        responses: {
          "200": { description: "Employee profile" },
          "403": { description: "Outside authorized scope" },
          "404": { description: "Not found in company" },
        },
      },
    },
    "/api/departments": {
      get: {
        tags: ["Departments"],
        summary: "List departments (OWNER, HR_ADMIN see all; DEPARTMENT_MANAGER sees assigned department only)",
        responses: { "200": { description: "Departments list" }, "403": { description: "Forbidden" } },
      },
      post: {
        tags: ["Departments"],
        summary: "Create department (OWNER only)",
        responses: { "201": { description: "Department created" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/attendance/daily": {
      get: {
        tags: ["Attendance"],
        summary: "View daily attendance scoped by company/department/supervision",
        responses: { "200": { description: "Attendance log" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/leave/requests/{id}/review": {
      post: {
        tags: ["Leave Management"],
        summary: "Review leave request (SUPERVISOR approves stage 1, DEPARTMENT_MANAGER recommends to HR, HR_ADMIN/OWNER finalizes)",
        responses: { "200": { description: "Reviewed" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/assets/{id}/assign": {
      post: {
        tags: ["Assets"],
        summary: "Assign asset (OWNER company-wide; SUPERVISOR for supervised employees only)",
        responses: { "200": { description: "Assigned" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/tasks": {
      get: {
        tags: ["Tasks"],
        summary: "List tasks scoped by company/department/supervision",
        responses: { "200": { description: "Tasks list" }, "403": { description: "Forbidden" } },
      },
      post: {
        tags: ["Tasks"],
        summary: "Create task (OWNER, HR_ADMIN, DEPARTMENT_MANAGER within own department)",
        responses: { "201": { description: "Task created" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/payroll/process": {
      post: {
        tags: ["Payroll"],
        summary: "Generate payroll drafts (HR_ADMIN only)",
        responses: { "201": { description: "Drafts created" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/payroll/{id}/draft": {
      patch: {
        tags: ["Payroll"],
        summary: "Edit payroll draft before finalization (HR_ADMIN only)",
        responses: { "200": { description: "Draft updated" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/payroll/{id}/status": {
      patch: {
        tags: ["Payroll"],
        summary: "Submit draft (HR_ADMIN) or finalize/approve/pay payroll (OWNER only)",
        responses: { "200": { description: "Status updated" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/payroll/payslips/my": {
      get: {
        tags: ["Payroll"],
        summary: "View own finalized payslips (APPROVED / PAID)",
        responses: { "200": { description: "Own finalized payslips" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/reports/dashboard": {
      get: {
        tags: ["Reports"],
        summary: "Role-scoped analytics summary (Company / Department / Team)",
        responses: { "200": { description: "Dashboard metrics" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/audit-logs": {
      get: {
        tags: ["Security & Audit"],
        summary: "View immutable company audit logs (OWNER only)",
        responses: { "200": { description: "Audit logs" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/settings": {
      get: {
        tags: ["Settings"],
        summary: "View company settings (OWNER & HR_ADMIN)",
        responses: { "200": { description: "Company settings" }, "403": { description: "Forbidden" } },
      },
    },
    "/api/settings/policies": {
      get: {
        tags: ["Settings"],
        summary: "View company policies (OWNER & HR_ADMIN)",
        responses: { "200": { description: "Policies" }, "403": { description: "Forbidden" } },
      },
      patch: {
        tags: ["Settings"],
        summary: "Update company policies (OWNER only)",
        responses: { "200": { description: "Policies updated" }, "403": { description: "Forbidden" } },
      },
    },
  },
} as const;
