# Oppidan ERMS — User Acceptance Testing (UAT) Verification Report

**Company Under Test**: Pioneer Precision Works Pvt. Ltd.  
**Test Suites**: `apps/api/test-uat-roles.ts` & `apps/api/test-rbac-security.ts`  
**Execution Status**: **Pending live PostgreSQL + Node.js execution** *(legacy UAT document updated to reflect the canonical 5 demo personas, hardened RBAC roles, and newly implemented security assertions — do not treat as passed until executed in a live DB environment)*.

## 1. Canonical System Personas

1. **OWNER (`Owner / Super Admin`)** — Jayesh Chaudhari (`jayesh.chaudhari@pioneerworks.demo`): Full company-scoped authority over settings, policies, users, roles, departments, payroll finalization, reports, and audit logs.
2. **HR_ADMIN (`HR / Admin`)** — Priya Sharma (`priya.sharma@pioneerworks.demo`): Workforce lifecycle, employee onboarding with operational user provisioning (`EMPLOYEE`, `SUPERVISOR`, `DEPARTMENT_MANAGER`), attendance corrections, leave approvals/balances, salary structures, and payroll drafts.
3. **DEPARTMENT_MANAGER (`Department Manager`)** — Sneha Kulkarni (`sneha.kulkarni@pioneerworks.demo`): Assigned to `Production` department; department directory, shifts, attendance monitoring, leave recommendations to HR (without balance mutation), and department tasks/reports.
4. **SUPERVISOR (`Supervisor`)** — Amit Patil (`amit.patil@pioneerworks.demo`): Assigned subordinates in `Production`; team attendance monitoring, supervised team task reviews, and asset handovers/returns for assigned employees.
5. **EMPLOYEE (`Employee`)** — Rahul Deshmukh (`rahul.deshmukh@pioneerworks.demo`): Self-service profile (`/api/employees/me`), attendance punch/history/correction requests, personal leave, assigned tasks, assigned assets, and own finalized payslips.

## 2. Updated UAT & Security Assertion Matrix

| ID | Role | Expected Behavior Under Hardened RBAC | Endpoint | Method | Expected Status |
|---|---|---|---|---|:---:|
| UAT-001 | **OWNER** | Login & session cookie/CSRF issuance | `/api/auth/login` | `POST` | 200 |
| UAT-002 | **OWNER** | Manage company settings & policies | `/api/settings/organization` | `PATCH` | 200 |
| UAT-003 | **OWNER** | Manage users & view role matrix | `/api/users` | `GET` | 200 |
| UAT-004 | **OWNER** | Inspect immutable audit logs | `/api/audit-logs` | `GET` | 200 |
| UAT-005 | **OWNER** | Cross-company employee read blocked | `/api/employees/:companyBId` | `GET` | 403 / 404 |
| UAT-006 | **HR_ADMIN** | Read company employee directory & create employee + login | `/api/employees` | `GET` / `POST` | 200 / 201 |
| UAT-007 | **HR_ADMIN** | Blocked from creating `OWNER` or `HR_ADMIN` users | `/api/users` | `POST` | 403 |
| UAT-008 | **HR_ADMIN** | Blocked from user management directory, audit logs, settings mutation | `/api/users`, `/api/audit-logs` | `GET` | 403 |
| UAT-009 | **HR_ADMIN** | Manage salary structures & payroll drafts | `/api/payroll/salary-structures` | `GET` | 200 |
| UAT-010 | **HR_ADMIN** | Blocked from finalizing payroll without reviewer permission | `/api/payroll/:id/status` | `PATCH` | 403 |
| UAT-011 | **DEPARTMENT_MANAGER** | View `Production` department & create department tasks | `/api/departments`, `/api/tasks` | `GET` / `POST` | 200 / 201 |
| UAT-012 | **DEPARTMENT_MANAGER** | Blocked from Quality Control department/employees/tasks | `/api/departments/:qcId` | `GET` | 403 |
| UAT-013 | **DEPARTMENT_MANAGER** | Leave recommendation forwards to `PENDING_HR` without balance change | `/api/leave/requests/:id/review` | `POST` | 200 |
| UAT-014 | **DEPARTMENT_MANAGER** | Blocked from payroll endpoints | `/api/payroll/salary-structures` | `GET` | 403 |
| UAT-015 | **SUPERVISOR** | View assigned subordinates & assign team assets | `/api/employees`, `/api/assets/:id/assign` | `GET` / `POST` | 200 |
| UAT-016 | **SUPERVISOR** | Blocked from unrelated employees, payroll, user management | `/api/employees/:qcId`, `/api/payroll/salary-structures` | `GET` | 403 |
| UAT-017 | **EMPLOYEE** | View own profile, tasks, assets, finalized payslips | `/api/employees/me`, `/api/tasks/my`, `/api/payroll/payslips/my` | `GET` | 200 |
| UAT-018 | **EMPLOYEE** | Blocked from directory, other employees' profiles/salaries, self role change | `/api/employees`, `/api/users/:id` | `GET` / `PATCH` | 403 |

## 3. Execution Command

```bash
cd apps/api
npx prisma migrate deploy && npx prisma generate && npm run prisma:seed
npm run test:rbac
npm run test:uat
```
