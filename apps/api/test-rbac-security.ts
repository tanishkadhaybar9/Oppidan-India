/**
 * Comprehensive RBAC, Authentication, Scope & Multi-Tenant Security Test Suite
 *
 * Run:
 *   cd apps/api
 *   npm run test:rbac
 */

import "dotenv/config";
import http from "http";
import crypto from "crypto";
import bcrypt from "bcrypt";
import app from "./src/server.js";
import { prisma } from "./src/lib/prisma.js";
import { UserRole, UserStatus, EmploymentStatus } from "./src/generated/prisma/client.js";
import { hashToken } from "./src/utils/jwt.js";

let server: http.Server;
let baseUrl: string;

const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD || "PioneerDemo@2026";

async function req(
  method: string,
  path: string,
  token?: string,
  body?: unknown,
  headers: Record<string, string> = {}
) {
  const h: Record<string, string> = {
    "Content-Type": "application/json",
    ...headers,
  };
  if (token) h["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }

  return {
    status: res.status,
    headers: res.headers,
    setCookie: res.headers.get("set-cookie"),
    data,
  };
}

async function loginAs(email: string, password = DEMO_PASSWORD) {
  const res = await req("POST", "/api/auth/login", undefined, { email, password });
  if (res.status !== 200 || !res.data?.data?.accessToken) {
    throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.data)}`);
  }
  return {
    token: res.data.data.accessToken as string,
    user: res.data.data.user,
    cookie: res.setCookie ? res.setCookie.split(";")[0]! : "",
  };
}

async function main() {
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, name: string, detail?: unknown) {
    if (condition) {
      console.log(`✅ PASS: ${name}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${name}`);
      if (detail !== undefined) console.error("   Detail:", detail);
      failed++;
    }
  }

  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  const companyBName = `ABC Manufacturing Pvt. Ltd. (${Date.now()})`;
  let companyBId = "";
  let companyBEmployeeId = "";
  let companyBUserId = "";
  let companyBDeptId = "";

  try {
    console.log("\n========================================================");
    console.log("  ERMS RBAC, AUTH & MULTI-TENANT SECURITY TEST SUITE    ");
    console.log("========================================================\n");

    // ─── 1. Unauthenticated & Workspace Registration Tampering Checks ────────
    const unauthRes = await req("GET", "/api/employees");
    assert(unauthRes.status === 401, "Unauthenticated request returns 401");

    const tamperedRegRes = await req("POST", "/api/auth/register", undefined, {
      name: "Attacker",
      companyName: `TamperCorp-${Date.now()}`,
      email: `attacker.${Date.now()}@evil.demo`,
      password: "Password@123",
      confirmPassword: "Password@123",
      role: "OWNER",
      companyId: "00000000-0000-0000-0000-000000000001",
    });
    assert(
      tamperedRegRes.status === 403,
      "Workspace registration blocks client-supplied role/companyId manipulation (403)"
    );

    const existingCompanyReg = await req("POST", "/api/auth/register", undefined, {
      name: "Rogue Co-Owner",
      companyName: "Pioneer Precision Works Pvt. Ltd.",
      email: `rogue.${Date.now()}@pioneerworks.demo`,
      password: "Password@123",
      confirmPassword: "Password@123",
    });
    assert(
      existingCompanyReg.status === 409,
      "Blocks adding additional initial owners/users to existing demo company via /register (409)"
    );

    // ─── 2. Login All 5 Fixed Demo Users ─────────────────────────────────────
    const owner = await loginAs("jayesh.chaudhari@pioneerworks.demo");
    const hr = await loginAs("priya.sharma@pioneerworks.demo");
    const supervisor = await loginAs("amit.patil@pioneerworks.demo");
    const manager = await loginAs("sneha.kulkarni@pioneerworks.demo");
    const employee = await loginAs("rahul.deshmukh@pioneerworks.demo");

    assert(owner.user.role === "OWNER", "Jayesh Chaudhari authenticated as OWNER");
    assert(hr.user.role === "HR_ADMIN", "Priya Sharma authenticated as HR_ADMIN");
    assert(supervisor.user.role === "SUPERVISOR", "Amit Patil authenticated as SUPERVISOR");
    assert(manager.user.role === "DEPARTMENT_MANAGER", "Sneha Kulkarni authenticated as DEPARTMENT_MANAGER");
    assert(employee.user.role === "EMPLOYEE", "Rahul Deshmukh authenticated as EMPLOYEE");

    const badLogin = await req("POST", "/api/auth/login", undefined, {
      email: "rahul.deshmukh@pioneerworks.demo",
      password: "WrongPassword!99",
    });
    assert(
      badLogin.status === 401 && badLogin.data?.message === "Invalid email or password",
      "Invalid password rejected with generic 401 message"
    );

    // Reset failedLoginAttempts on Rahul so subsequent tests stay clean
    await prisma.user.update({
      where: { id: employee.user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });

    // Lookup Pioneer company records for scoped tests
    const companyAId = owner.user.companyId as string;
    const allDeptsA = await prisma.department.findMany({ where: { companyId: companyAId } });
    const prodDept = allDeptsA.find((d) => d.name === "Production")!;
    const qcDept = allDeptsA.find((d) => d.name === "Quality Control")!;
    const qcEmp = await prisma.employee.findFirstOrThrow({
      where: { companyId: companyAId, departmentId: qcDept.id },
    });
    const rahulEmp = await prisma.employee.findFirstOrThrow({
      where: { companyId: companyAId, userId: employee.user.id },
    });

    // Create isolated Company B ("ABC Manufacturing Pvt. Ltd.") for cross-tenant tests
    const hashB = await bcrypt.hash("CompanyB@1234", 10);
    const companyB = await prisma.company.create({ data: { name: companyBName } });
    companyBId = companyB.id;
    const deptB = await prisma.department.create({
      data: { companyId: companyBId, name: "Assembly" },
    });
    companyBDeptId = deptB.id;
    const userB = await prisma.user.create({
      data: {
        companyId: companyBId,
        name: "Company B Owner",
        email: `owner.companyb.${Date.now()}@abcmfg.demo`,
        passwordHash: hashB,
        role: UserRole.OWNER,
        status: UserStatus.ACTIVE,
      },
    });
    companyBUserId = userB.id;
    const empB = await prisma.employee.create({
      data: {
        companyId: companyBId,
        userId: userB.id,
        departmentId: deptB.id,
        employeeCode: "ABC-0001",
        name: "Company B Employee",
        email: userB.email,
        role: "OWNER",
        status: EmploymentStatus.ACTIVE,
      },
    });
    companyBEmployeeId = empB.id;

    // ─── 3. OWNER TESTS (Jayesh Chaudhari) ───────────────────────────────────
    const ownerDash = await req("GET", "/api/reports/dashboard", owner.token);
    assert(ownerDash.status === 200, "Owner can access company-wide reports dashboard");

    const ownerUsers = await req("GET", "/api/users", owner.token);
    assert(ownerUsers.status === 200, "Owner can list company users");

    const ownerAudit = await req("GET", "/api/audit-logs", owner.token);
    assert(ownerAudit.status === 200, "Owner can view company audit logs");

    const ownerSelfRole = await req("PATCH", `/api/users/${owner.user.id}`, owner.token, {
      role: "EMPLOYEE",
    });
    assert(ownerSelfRole.status === 403, "Owner cannot change their own role");

    const ownerCrossCompany = await req("GET", `/api/employees/${companyBEmployeeId}`, owner.token);
    assert(
      ownerCrossCompany.status === 403 || ownerCrossCompany.status === 404,
      "Owner cannot access Company B employee record",
      ownerCrossCompany.status
    );

    // ─── 4. HR_ADMIN TESTS (Priya Sharma) ────────────────────────────────────
    const hrEmps = await req("GET", "/api/employees", hr.token);
    assert(hrEmps.status === 200, "HR_ADMIN can view company employee directory");

    const hrSalaryList = await req("GET", "/api/payroll/salary-structures", hr.token);
    assert(hrSalaryList.status === 200, "HR_ADMIN can view salary structures");

    const hrUsers = await req("GET", "/api/users", hr.token);
    assert(hrUsers.status === 403, "HR_ADMIN cannot access user management (403)");

    const hrSelfEscalate = await req("PATCH", `/api/users/${hr.user.id}`, hr.token, {
      role: "OWNER",
    });
    assert(hrSelfEscalate.status === 403, "HR_ADMIN cannot assign themselves OWNER privileges (403)");

    const hrAudit = await req("GET", "/api/audit-logs", hr.token);
    assert(hrAudit.status === 403, "HR_ADMIN cannot view audit logs by default (403)");

    const hrSettingsPatch = await req("PATCH", "/api/settings/organization", hr.token, {
      phone: "+91 20 12345678",
    });
    assert(hrSettingsPatch.status === 403, "HR_ADMIN cannot mutate company settings (403)");

    const hrCrossCompany = await req("GET", `/api/employees/${companyBEmployeeId}`, hr.token);
    assert(
      hrCrossCompany.status === 403 || hrCrossCompany.status === 404,
      "HR_ADMIN cannot access Company B records"
    );

    // HR can onboard employee + operational EMPLOYEE login account, but cannot create OWNER or HR_ADMIN
    const hrCreateOwnerRes = await req("POST", "/api/users", hr.token, {
      name: "Unauthorized Owner",
      email: `unauth.owner.${Date.now()}@pioneerworks.demo`,
      password: "StrongPass@2026",
      role: "OWNER",
    });
    assert(hrCreateOwnerRes.status === 403, "HR_ADMIN cannot provision OWNER user accounts (403)");

    const hrCreateSecondHrRes = await req("POST", "/api/users", hr.token, {
      name: "Unauthorized HR",
      email: `unauth.hr.${Date.now()}@pioneerworks.demo`,
      password: "StrongPass@2026",
      role: "HR_ADMIN",
    });
    assert(hrCreateSecondHrRes.status === 403, "HR_ADMIN cannot provision HR_ADMIN user accounts (403)");

    const onboardEmail = `onboarded.emp.${Date.now()}@pioneerworks.demo`;
    const hrOnboardRes = await req("POST", "/api/employees", hr.token, {
      name: "Onboarded Machinist",
      email: onboardEmail,
      employeeCode: `PPW-TEST-${Date.now()}`,
      departmentId: prodDept.id,
      createUserAccount: true,
      accountRole: "EMPLOYEE",
      initialPassword: "OnboardPass@2026",
    });
    assert(
      hrOnboardRes.status === 201 && Boolean(hrOnboardRes.data?.data?.employee?.userId),
      "HR_ADMIN can onboard employee with linked operational EMPLOYEE login account (201)"
    );
    if (hrOnboardRes.data?.data?.employee?.id) {
      const dupProvision = await req(
        "POST",
        `/api/employees/${hrOnboardRes.data.data.employee.id}/provision-account`,
        hr.token,
        { role: "EMPLOYEE", initialPassword: "AnotherPass@2026" }
      );
      assert(
        dupProvision.status === 409,
        "Prevents provisioning multiple unrelated login accounts for one employee (409)"
      );
      await prisma.employee.delete({ where: { id: hrOnboardRes.data.data.employee.id } });
    }
    await prisma.user.deleteMany({ where: { email: onboardEmail } });

    // HR creates draft payroll vs cannot finalize payroll
    const draftPayroll = await prisma.payroll.create({
      data: {
        companyId: companyAId,
        payrollCode: `PAY-TEST-${Date.now()}`,
        employeeId: rahulEmp.id,
        departmentId: prodDept.id,
        month: 12,
        year: 2026,
        status: "DRAFT",
        basicSalary: 28000,
        grossSalary: 45000,
        totalDeductions: 2000,
        netSalary: 43000,
      },
    });
    const hrFinalizeRes = await req("PATCH", `/api/payroll/${draftPayroll.id}/status`, hr.token, {
      status: "APPROVED",
    });
    assert(hrFinalizeRes.status === 403, "HR_ADMIN cannot finalize payroll without reviewer permission (403)");

    const ownerFinalizeRes = await req("PATCH", `/api/payroll/${draftPayroll.id}/status`, owner.token, {
      status: "APPROVED",
    });
    assert(ownerFinalizeRes.status === 200, "OWNER can review and finalize payroll draft (200)");
    await prisma.payroll.delete({ where: { id: draftPayroll.id } });

    // ─── 5. SUPERVISOR TESTS (Amit Patil) ────────────────────────────────────
    const supEmps = await req("GET", "/api/employees", supervisor.token);
    const supEmpIds = (supEmps.data?.data?.employees || []).map((e: any) => e.id);
    assert(
      supEmps.status === 200 && supEmpIds.includes(rahulEmp.id) && !supEmpIds.includes(qcEmp.id),
      "SUPERVISOR sees assigned subordinates (Rahul) and NOT unrelated QC employees"
    );

    const supViewUnrelated = await req("GET", `/api/employees/${qcEmp.id}`, supervisor.token);
    assert(supViewUnrelated.status === 403, "SUPERVISOR cannot view unrelated employee details (403)");

    const supPayroll = await req("GET", "/api/payroll/salary-structures", supervisor.token);
    assert(supPayroll.status === 403, "SUPERVISOR cannot access payroll (403)");

    const supUsers = await req("GET", "/api/users", supervisor.token);
    assert(supUsers.status === 403, "SUPERVISOR cannot access user management (403)");

    const availAsset = await prisma.asset.findFirst({
      where: { companyId: companyAId, status: "AVAILABLE" },
    });
    if (availAsset) {
      const supAssignUnrelated = await req(
        "POST",
        `/api/assets/${availAsset.id}/assign`,
        supervisor.token,
        { employeeId: qcEmp.id }
      );
      assert(
        supAssignUnrelated.status === 403,
        "SUPERVISOR cannot assign asset to employee outside supervision scope (403)"
      );

      const supAssignTeam = await req(
        "POST",
        `/api/assets/${availAsset.id}/assign`,
        supervisor.token,
        { employeeId: rahulEmp.id, notes: "Security test handover" }
      );
      assert(supAssignTeam.status === 200, "SUPERVISOR can assign available asset to supervised employee");

      // Return it back to restore clean state
      await req("POST", `/api/assets/${availAsset.id}/return`, supervisor.token, {
        conditionAtReturn: "GOOD",
      });
    }

    // ─── 6. DEPARTMENT_MANAGER TESTS (Sneha Kulkarni — Production) ───────────
    const mgrDepts = await req("GET", "/api/departments", manager.token);
    const mgrDeptIds = (mgrDepts.data?.data?.departments || []).map((d: any) => d.id);
    assert(
      mgrDepts.status === 200 && mgrDeptIds.includes(prodDept.id) && !mgrDeptIds.includes(qcDept.id),
      "DEPARTMENT_MANAGER sees only Production department"
    );

    const mgrOtherDept = await req("GET", `/api/departments/${qcDept.id}`, manager.token);
    assert(mgrOtherDept.status === 403, "DEPARTMENT_MANAGER cannot access Quality Control department (403)");

    const mgrOtherEmp = await req("GET", `/api/employees/${qcEmp.id}`, manager.token);
    assert(mgrOtherEmp.status === 403, "DEPARTMENT_MANAGER cannot access QC employee record (403)");

    const mgrCreateProdTask = await req("POST", "/api/tasks", manager.token, {
      title: "Production Line Check",
      departmentId: prodDept.id,
      assignedEmployeeId: rahulEmp.id,
      priority: "MEDIUM",
    });
    assert(mgrCreateProdTask.status === 201, "DEPARTMENT_MANAGER can create task in Production department");
    if (mgrCreateProdTask.data?.data?.id) {
      await prisma.task.delete({ where: { id: mgrCreateProdTask.data.data.id } });
    }

    const mgrCreateQcTask = await req("POST", "/api/tasks", manager.token, {
      title: "Unauthorized QC Task",
      departmentId: qcDept.id,
      assignedEmployeeId: qcEmp.id,
    });
    assert(mgrCreateQcTask.status === 403, "DEPARTMENT_MANAGER cannot create task in another department (403)");

    const mgrPayroll = await req("GET", "/api/payroll/salary-structures", manager.token);
    assert(mgrPayroll.status === 403, "DEPARTMENT_MANAGER cannot access payroll (403)");

    // Manager leave recommendation test (must move to PENDING_HR without modifying balance)
    const lt = await prisma.leaveType.findFirstOrThrow({ where: { companyId: companyAId } });
    const leaveReq = await prisma.leaveRequest.create({
      data: {
        companyId: companyAId,
        employeeId: rahulEmp.id,
        leaveTypeId: lt.id,
        startDate: "2027-02-10",
        endDate: "2027-02-10",
        days: 1,
        reason: "Personal errand",
        status: "PENDING_MANAGER",
        currentStage: "MANAGER",
      },
    });
    const balBefore = await prisma.leaveBalance.findFirst({
      where: { companyId: companyAId, employeeId: rahulEmp.id, leaveTypeId: lt.id },
    });
    const mgrRecommend = await req("POST", `/api/leave/requests/${leaveReq.id}/review`, manager.token, {
      action: "REJECT",
      rejectionReason: "Critical shift coverage needed",
    });
    const balAfter = await prisma.leaveBalance.findFirst({
      where: { companyId: companyAId, employeeId: rahulEmp.id, leaveTypeId: lt.id },
    });
    assert(
      mgrRecommend.status === 200 &&
        mgrRecommend.data?.data?.status === "PENDING_HR" &&
        mgrRecommend.data?.data?.managerRecommendation === "RECOMMEND_REJECT" &&
        balBefore?.usedDays === balAfter?.usedDays,
      "DEPARTMENT_MANAGER recommendation forwards to HR without finalizing or changing balances"
    );
    await prisma.leaveRequest.delete({ where: { id: leaveReq.id } });

    // ─── 7. EMPLOYEE TESTS (Rahul Deshmukh) ──────────────────────────────────
    const empMe = await req("GET", "/api/employees/me", employee.token);
    assert(empMe.status === 200 && empMe.data?.data?.employee?.id === rahulEmp.id, "EMPLOYEE can view own profile");

    const empList = await req("GET", "/api/employees", employee.token);
    assert(empList.status === 403, "EMPLOYEE cannot access HR employee directory (403)");

    const empOtherProfile = await req("GET", `/api/employees/${qcEmp.id}`, employee.token);
    assert(empOtherProfile.status === 403, "EMPLOYEE cannot view another employee's profile (403)");

    const empMyPayslips = await req("GET", "/api/payroll/payslips/my", employee.token);
    assert(empMyPayslips.status === 200, "EMPLOYEE can view own finalized payslips");

    const empOtherSalary = await req("GET", `/api/payroll/salary-structures/employee/${qcEmp.id}`, employee.token);
    assert(empOtherSalary.status === 403, "EMPLOYEE cannot view another employee's salary (403)");

    const empMyTasks = await req("GET", "/api/tasks/my", employee.token);
    assert(empMyTasks.status === 200, "EMPLOYEE can view own assigned tasks");

    const empSelfRoleChange = await req("PATCH", `/api/users/${employee.user.id}`, employee.token, {
      role: "OWNER",
    });
    assert(empSelfRoleChange.status === 403, "EMPLOYEE cannot change own role via API (403)");

    const empCrossCompany = await req("GET", `/api/employees/${companyBEmployeeId}`, employee.token);
    assert(
      empCrossCompany.status === 403 || empCrossCompany.status === 404,
      "EMPLOYEE cannot access Company B employee record"
    );

    const empCrossDept = await req("GET", `/api/departments/${companyBDeptId}`, employee.token);
    assert(empCrossDept.status === 403, "EMPLOYEE cannot access Company B department");

    // ─── 8. Password Reset & Session Revocation Test ─────────────────────────
    const rawResetToken = crypto.randomBytes(32).toString("hex");
    await prisma.passwordResetToken.create({
      data: {
        tokenHash: hashToken(rawResetToken),
        userId: employee.user.id,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });
    const newPass = "RahulNewPass@2026";
    const resetRes = await req("POST", "/api/auth/reset-password", undefined, {
      token: rawResetToken,
      password: newPass,
      confirmPassword: newPass,
    });
    assert(resetRes.status === 200, "Password reset succeeds with valid hashed single-use token");

    const oldTokenCheck = await req("GET", "/api/auth/me", employee.token);
    assert(oldTokenCheck.status === 401, "Access token issued before password reset is rejected (401)");

    // Restore Rahul's original demo password
    await prisma.user.update({
      where: { id: employee.user.id },
      data: { passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12), passwordChangedAt: null },
    });

    // ─── 9. Audit Log Integrity Check ────────────────────────────────────────
    const recentAudits = await prisma.auditLog.findMany({
      where: { companyId: companyAId },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    const hasUnauthorizedAudit = recentAudits.some((a) => a.action === "UNAUTHORIZED_ACCESS");
    const leaksSecret = recentAudits.some((a) => {
      const str = JSON.stringify(a);
      return str.includes(DEMO_PASSWORD) || str.includes(rawResetToken);
    });
    assert(hasUnauthorizedAudit, "Audit logs capture unauthorized 403 access attempts");
    assert(!leaksSecret, "Audit logs never contain plaintext passwords or reset tokens");
  } finally {
    if (companyBId) {
      await prisma.company.delete({ where: { id: companyBId } }).catch(() => {});
    }
    server.close();
    await prisma.$disconnect();
  }

  console.log(`\n========================================================`);
  console.log(`  SECURITY TEST SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log(`========================================================\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Test suite crashed:", err);
  process.exit(1);
});
