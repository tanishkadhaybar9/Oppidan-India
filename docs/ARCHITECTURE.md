# Oppidan ERMS — System Architecture & Design Specification

## 1. Executive Architecture Overview

The **Oppidan Employee & Resource Management System (ERMS)** is an enterprise HRMS designed for multi-tenant workforce management, shift scheduling, leave approval hierarchies, hardware asset lifecycle tracking, task management, and payroll processing.

The platform follows a decoupled, cloud-native architecture:
- **Frontend SPA**: React 19 + TypeScript + Vite 8.3.3 + Tailwind CSS v4 deployed on Vercel Edge.
- **Backend API**: Node.js + Express + TypeScript deployed on Render Web Services.
- **Relational Database**: PostgreSQL hosted on Neon Serverless (TLS 1.3 encrypted, automated WAL archives and Point-In-Time-Recovery).
- **ORM**: Prisma 6.19.3 with strictly typed schema definitions and migration tracking.

```mermaid
flowchart TD
    subgraph ClientLayer["Frontend Client (Vercel Edge)"]
        Browser["Web Browser (Desktop / Tablet / Mobile)"]
        ViteApp["React 19 SPA (Vite 8.3.3)"]
        Router["React Router v7 (Lazy Loaded Chunks)"]
        AuthCtx["Auth Context (JWT + Memory Cache)"]
        Browser --> ViteApp
        ViteApp --> Router
        ViteApp --> AuthCtx
    end

    subgraph ApiGateway["Backend API (Render Web Service)"]
        Express["Express Server (Node.js + TS)"]
        CorsMW["CORS & Cookie Parser"]
        ProfilerMW["Request Profiler & Latency Tracker"]
        AuthMW["JWT Authentication & RBAC Guard"]
        SanitizeLogger["Sanitizing Logger & Error Tracker"]
        
        Express --> CorsMW
        CorsMW --> ProfilerMW
        ProfilerMW --> AuthMW
        AuthMW --> SanitizeLogger
    end

    subgraph DomainModules["Core Business Services"]
        AuthSvc["Auth & Tenant Service"]
        EmpSvc["Employee & Hierarchy Service"]
        AttSvc["Attendance & Shift Service"]
        LeaveSvc["Leave Rules & Multi-Stage Approvals"]
        AssetSvc["Asset Lifecycle & Maintenance"]
        TaskSvc["Task Management & Review"]
        PayrollSvc["Payroll & Salary Calculator"]
        AuditSvc["Audit Logger & Notifications"]
        DiagSvc["Health & System Diagnostics"]
    end

    subgraph DataLayer["Persistence Layer (Neon PostgreSQL)"]
        PrismaORM["Prisma Client 6.19.3"]
        NeonDB[("PostgreSQL Serverless (Neon TLS 1.3)")]
        WAL["Continuous WAL Archiving & PITR"]
        
        PrismaORM --> NeonDB
        NeonDB --> WAL
    end

    AuthCtx -->|HTTPS / REST API| Express
    SanitizeLogger --> DomainModules
    DomainModules --> PrismaORM
```

---

## 2. Security & Multi-Tenancy Architecture

### 2.1 Workspace Isolation
Every primary domain model in the database (`Employee`, `Department`, `Designation`, `AttendanceRecord`, `LeaveRequest`, `Asset`, `Task`, `PayrollRecord`, `AuditLog`, `Notification`) is partitioned by `companyId`.
- Queries are automatically scoped to the authenticated tenant's `companyId`.
- Cross-company data leaks are prevented at the service and query layer.

### 2.2 Authentication, Workspace Onboarding & Token Rotation
1. **First-Time Workspace Registration**: `POST /api/auth/register` runs in a `Serializable` Prisma transaction creating a new `Company`, initial `OWNER`, linked `Employee`, and `WORKSPACE_CREATED` audit record. Client-supplied `role`, `status`, or `companyId` fields are rejected (`403`/`400`), and duplicate company names are blocked (`409`) so existing companies must provision accounts internally.
2. **Access Tokens**: Short-lived JSON Web Tokens (`JWT_ACCESS_SECRET`) carrying `userId`, `companyId`, and `role`; `authenticate` re-verifies account `ACTIVE` status, `passwordChangedAt`, and derives authoritative permissions and `ScopeContext` from PostgreSQL.
3. **Refresh Tokens & CSRF**: Cryptographically hashed (`SHA-256`) rotating refresh tokens stored in `HttpOnly`, `SameSite` cookies alongside a double-submit `X-CSRF-Token` cookie for state-changing requests.
4. **Password Security & Lockout**: Passwords hashed with `bcrypt`; repeated failed logins (`MAX_FAILED_LOGIN_ATTEMPTS`) trigger temporary lockout (`lockedUntil`), single-use hashed `PasswordResetToken` reset flows revoke prior sessions.
5. **Account Provisioning**: `OWNER` provisions company accounts across all roles (`POST /api/users`); `HR_ADMIN` can onboard employees with linked operational credentials (`EMPLOYEE`, `SUPERVISOR`, `DEPARTMENT_MANAGER`) via `POST /api/employees` or `POST /api/employees/:id/provision-account`.

### 2.3 Role-Based Access Control (RBAC) & Scope Matrix

Every protected endpoint denies by default via `requirePermission`/`requireAnyPermission` (`apps/api/src/permissions/permissions.ts`) and scopes database queries via `ScopeContext` (`apps/api/src/permissions/scope.ts`).

| Module | OWNER (`COMPANY`) | HR_ADMIN (`COMPANY`) | DEPARTMENT_MANAGER (`DEPARTMENT`) | SUPERVISOR (`SUPERVISED`) | EMPLOYEE (`OWN`) |
|---|:---:|:---:|:---:|:---:|:---:|
| **Workspace Settings & Policies** | Full | View Only | Denied | Denied | Denied |
| **User & Role Management** | Full | Provision Operational Employees | Denied | Denied | Denied |
| **Audit Logs & Diagnostics** | Full | Denied | Denied | Denied | Denied |
| **Employee Directory** | All Company | All Company | Assigned Dept | Supervised Team | Self (`/me`) |
| **Attendance Punch & Logs** | All + Review | All + Approve | Assigned Dept | Supervised Team | Self + Request |
| **Leave Management** | Monitor / Override | Final Approve & Config | Recommend to HR | Supervisor Stage | Self Apply / Cancel |
| **Hardware Assets** | Full + Policies | View Company | View Dept | Handover/Return Team | My Assets |
| **Tasks & Reviews** | All Company | Manage | Dept Tasks/Review | Team Updates/Review | Update Assigned |
| **Payroll Processing** | Review & Finalize | Salary & Drafts | Denied | Denied | Own Finalized Payslips |

---

## 3. Data Flow Architecture

### 3.1 Attendance Clock-In & Verification
```mermaid
sequenceDiagram
    autonumber
    actor Emp as Employee
    participant UI as Web Frontend (AppLayout)
    participant API as Express API (/attendance/clock-in)
    participant Shift as Shift & Rules Engine
    participant DB as Neon PostgreSQL

    Emp->>UI: Click "Clock In"
    UI->>API: POST /api/attendance/clock-in { notes }
    API->>DB: Query today's existing punch for employee
    alt Already Clocked In
        DB-->>API: Active record exists
        API-->>UI: 400 Bad Request ("Already clocked in")
    else Valid Punch
        API->>Shift: Compare punch time against assigned Shift
        Shift-->>API: Determine status (PRESENT vs LATE)
        API->>DB: Insert AttendanceRecord & write AuditLog
        DB-->>API: Saved record
        API-->>UI: 200 OK { attendanceRecord }
        UI-->>Emp: Update dashboard status indicator
    end
```

### 3.2 Multi-Stage Leave Approval
```mermaid
sequenceDiagram
    autonumber
    actor Emp as Employee
    actor Sup as Direct Supervisor
    actor Mgr as Department Manager
    actor HR as HR_ADMIN
    participant API as Express API
    participant DB as Neon PostgreSQL

    Emp->>API: POST /api/leave/requests (startDate, endDate, reason)
    API->>DB: Check leave balance & active holidays
    API->>DB: Create LeaveRequest (status: PENDING_SUPERVISOR)
    API->>DB: Emit Notification to Supervisor
    
    Sup->>API: POST /api/leave/requests/:id/review
    API->>DB: Advance to PENDING_MANAGER (or PENDING_HR)

    Mgr->>API: POST /api/leave/requests/:id/review (recommend)
    API->>DB: Record recommendation & forward to PENDING_HR (balances unchanged)
    
    HR->>API: POST /api/leave/requests/:id/review (APPROVE)
    API->>DB: Atomic status update -> APPROVED
    API->>DB: Deduct allocated balance & sync Attendance
    API->>DB: Emit Notification to Employee ("Leave Approved")
```

---

## 4. Performance, Resiliency & Monitoring

### 4.1 Frontend Code Splitting
- All 28+ application pages are split using `React.lazy()` and dynamic imports.
- Reusable libraries (`react`, `react-dom`, `react-router-dom`) are bundled into an independent `vendor-react` chunk.
- Icons are bundled into an isolated `vendor-icons` chunk.
- Initial bundle payload is reduced to **59.77 kB** (from >1,050 kB).

### 4.2 Backend Diagnostics & Telemetry
- **Latency Profiler**: Tracks median and peak response times per route.
- **Ring-Buffer Error Tracker**: In-memory ring buffer capturing the 50 most recent operational exceptions.
- **Neon Health Probes**: Real-time roundtrip query latency monitoring exposed on `/settings/health`.
- **Global Error Boundary**: Client-side React error boundary preventing white-screen cascades on unexpected runtime errors.

