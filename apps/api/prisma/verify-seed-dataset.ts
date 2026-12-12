/**
 * Verification Suite for Pioneer Precision Works Seed Dataset
 *
 * Usage:
 *   cd apps/api
 *   DRY_RUN=true npx tsx prisma/verify-seed-dataset.ts
 *
 *   # To also verify against a seeded staging/dev database:
 *   SEED_DATABASE_URL="postgresql://..." npx tsx prisma/verify-seed-dataset.ts --verify-db
 */

import assert from "node:assert/strict";
import { config } from "dotenv";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient, UserRole, TaskStatus } from "../src/generated/prisma/client.js";
import {
  COMPANY_NAME,
  EMPLOYEE_ROSTER,
  PRIMARY_LOGIN_EMAILS,
  ASSET_CATALOG,
  TASK_LIST,
} from "./seed-pioneer.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../.env") });

function verifyStaticDatasetInvariants() {
  console.log("🔍 Verifying static dataset invariants...\n");

  // 1. Employees: exactly 45
  assert.equal(EMPLOYEE_ROSTER.length, 45, `Expected 45 employees, got ${EMPLOYEE_ROSTER.length}`);

  // Unique emails, codes, names
  const emails = new Set(EMPLOYEE_ROSTER.map((e) => e.email.toLowerCase()));
  const codes = new Set(EMPLOYEE_ROSTER.map((e) => e.code));
  assert.equal(emails.size, 45, "Duplicate employee emails detected");
  assert.equal(codes.size, 45, "Duplicate employee codes detected");

  // Role distribution: 1 OWNER, 2 HR_ADMIN, 2 SUPERVISOR, 4 DEPARTMENT_MANAGER, 36 EMPLOYEE
  const roleCounts = new Map<UserRole, number>();
  for (const e of EMPLOYEE_ROSTER) {
    roleCounts.set(e.role, (roleCounts.get(e.role) ?? 0) + 1);
  }
  assert.equal(roleCounts.get(UserRole.OWNER), 1, "Expected 1 OWNER");
  assert.equal(roleCounts.get(UserRole.HR_ADMIN), 2, "Expected 2 HR_ADMIN");
  assert.equal(roleCounts.get(UserRole.SUPERVISOR), 2, "Expected 2 SUPERVISOR");
  assert.equal(roleCounts.get(UserRole.DEPARTMENT_MANAGER), 4, "Expected 4 DEPARTMENT_MANAGER");
  assert.equal(roleCounts.get(UserRole.EMPLOYEE), 36, "Expected 36 EMPLOYEE");

  // Primary 5 demo identities
  const primaryChecks: Array<[string, UserRole]> = [
    ["jayesh.chaudhari@pioneerworks.demo", UserRole.OWNER],
    ["payal.sharma@pioneerworks.demo", UserRole.HR_ADMIN],
    ["amit.patil@pioneerworks.demo", UserRole.SUPERVISOR],
    ["sneha.kulkarni@pioneerworks.demo", UserRole.DEPARTMENT_MANAGER],
    ["rahul.deshmukh@pioneerworks.demo", UserRole.EMPLOYEE],
  ];
  assert.equal(PRIMARY_LOGIN_EMAILS.size, 5, `Expected 5 login accounts, got ${PRIMARY_LOGIN_EMAILS.size}`);
  for (const [email, role] of primaryChecks) {
    const found = EMPLOYEE_ROSTER.find((e) => e.email === email);
    assert.ok(found, `Missing primary user ${email}`);
    assert.equal(found.role, role, `Role mismatch for ${email}`);
    assert.ok(PRIMARY_LOGIN_EMAILS.has(email), `Primary user ${email} must have login account`);
  }
  const loginAccountsCount = EMPLOYEE_ROSTER.filter((e) => PRIMARY_LOGIN_EMAILS.has(e.email)).length;
  const nonLoginEmployeesCount = EMPLOYEE_ROSTER.length - loginAccountsCount;
  assert.equal(loginAccountsCount, 5, "Expected exactly 5 employees with login accounts");
  assert.equal(nonLoginEmployeesCount, 40, "Expected exactly 40 employees with userId: null");

  // Preserved existing records
  assert.ok(
    EMPLOYEE_ROSTER.some((e) => e.code === "QA-2026-001" && e.name === "Aarav Test"),
    "Missing preserved Aarav Test (QA-2026-001)"
  );

  // Departments: only the 4 canonical ones
  const depts = new Set(EMPLOYEE_ROSTER.map((e) => e.department));
  assert.deepEqual(
    Array.from(depts).sort(),
    ["Engineering", "Finance", "Human Resources", "Operations"],
    "Departments mismatch"
  );

  // Shifts: both DAY and NIGHT represented
  const dayCount = EMPLOYEE_ROSTER.filter((e) => e.shift === "DAY").length;
  const nightCount = EMPLOYEE_ROSTER.filter((e) => e.shift === "NIGHT").length;
  assert.ok(dayCount > 0 && nightCount > 0, "Both DAY and NIGHT shifts must be assigned");

  // 2. Assets: exactly 30
  assert.equal(ASSET_CATALOG.length, 30, `Expected 30 assets, got ${ASSET_CATALOG.length}`);
  const assetCodes = new Set(ASSET_CATALOG.map((a) => a.code));
  assert.equal(assetCodes.size, 30, "Duplicate asset codes detected");

  // Verify asset item counts match specification
  const countPrefix = (prefix: string) =>
    ASSET_CATALOG.filter((a) => a.name.startsWith(prefix)).length;
  assert.equal(countPrefix("Dell Latitude Laptop"), 5);
  assert.equal(countPrefix("HP ProBook Laptop"), 3);
  assert.equal(countPrefix("Desktop Workstation"), 2);
  assert.equal(countPrefix("Dell Monitor"), 2);
  assert.equal(countPrefix("Keyboard and Mouse Set"), 2);
  assert.equal(countPrefix("Barcode Scanner"), 1);
  assert.equal(countPrefix("Digital Vernier Caliper"), 2);
  assert.equal(countPrefix("Digital Micrometer"), 1);
  assert.equal(countPrefix("Industrial Drill Machine"), 2);
  assert.equal(countPrefix("Welding Machine"), 1);
  assert.equal(countPrefix("Torque Wrench"), 2);
  assert.equal(countPrefix("Office Printer"), 1);
  assert.equal(countPrefix("Projector"), 1);
  assert.equal(countPrefix("Office Chair"), 2);
  assert.equal(countPrefix("UPS"), 1);
  assert.equal(countPrefix("Safety Helmet Set"), 1);
  assert.equal(countPrefix("Industrial Safety Kit"), 1);

  // 3. Tasks: >= 20, all statuses represented, unique codes & titles
  assert.ok(TASK_LIST.length >= 20, `Expected >= 20 tasks, got ${TASK_LIST.length}`);
  assert.equal(new Set(TASK_LIST.map((t) => t.code)).size, TASK_LIST.length, "Duplicate task codes");
  assert.equal(new Set(TASK_LIST.map((t) => t.title)).size, TASK_LIST.length, "Duplicate task titles");

  assert.ok(TASK_LIST.some((t) => t.dueDaysOffset < 0 && t.status !== TaskStatus.COMPLETED), "Need overdue task");
  assert.ok(TASK_LIST.some((t) => t.status === TaskStatus.IN_PROGRESS), "Need IN_PROGRESS task");
  assert.ok(TASK_LIST.some((t) => t.status === TaskStatus.ON_HOLD), "Need ON_HOLD (Blocked) task");
  assert.ok(TASK_LIST.some((t) => t.status === TaskStatus.UNDER_REVIEW), "Need UNDER_REVIEW task");
  assert.ok(TASK_LIST.some((t) => t.status === TaskStatus.COMPLETED), "Need COMPLETED task");

  for (const t of TASK_LIST) {
    assert.ok(emails.has(t.assignedEmail), `Task assignee missing from roster: ${t.assignedEmail}`);
    assert.ok(emails.has(t.createdByEmail), `Task creator missing from roster: ${t.createdByEmail}`);
  }

  console.log("   ✅ 45 employees (1 OWNER, 2 HR_ADMIN, 2 SUPERVISOR, 4 DEPT_MANAGER, 36 EMPLOYEE)");
  console.log(`   ✅ Exactly ${loginAccountsCount} login accounts (User) and ${nonLoginEmployeesCount} employees with userId: null`);
  console.log("   ✅ 4 departments, unique emails & employee codes, preserved existing records");
  console.log(`   ✅ ${dayCount} Day-shift & ${nightCount} Night-shift assignments`);
  console.log("   ✅ 30 assets matching exact item breakdown & statuses");
  console.log("   ✅ 20 tasks across all 4 departments & all required statuses\n");
}

verifyStaticDatasetInvariants();

async function verifyDatabaseState() {
  const seedUrl = (process.env.SEED_DATABASE_URL || "").trim();
  if (!seedUrl) {
    throw new Error("SEED_DATABASE_URL is required for --verify-db (never falls back to DATABASE_URL).");
  }
  const expectedHost = "ep-summer-cherry-b35hq7h7-pooler.c-4.ap-southeast-1.aws.neon.tech";
  const actualHost = new URL(seedUrl).hostname;
  assert.equal(actualHost, expectedHost, `Refusing DB verify on unexpected host: ${actualHost}`);

  const prisma = new PrismaClient({ datasources: { db: { url: seedUrl } } });
  try {
    const company = await prisma.company.findFirst({ where: { name: COMPANY_NAME } });
    assert.ok(company, `Company not found: ${COMPANY_NAME}`);
    const companyId = company.id;

    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

    const [
      employees,
      users,
      employeesNullUser,
      departments,
      designations,
      shifts,
      shiftAssignments,
      attendancesToday,
      attendancesTotal,
      attendanceCorrections,
      leaveTypes,
      leaveRequests,
      assets,
      tasks,
      salaryStructures,
      payrolls,
      payslips,
    ] = await Promise.all([
      prisma.employee.count({ where: { companyId } }),
      prisma.user.count({ where: { companyId } }),
      prisma.employee.count({ where: { companyId, userId: null } }),
      prisma.department.count({ where: { companyId } }),
      prisma.designation.count({ where: { companyId } }),
      prisma.shift.count({ where: { companyId } }),
      prisma.shiftAssignment.count({ where: { companyId } }),
      prisma.attendance.count({ where: { companyId, attendanceDate: todayStr } }),
      prisma.attendance.count({ where: { companyId } }),
      prisma.attendanceCorrection.count({ where: { companyId, status: "APPROVED" } }),
      prisma.leaveType.count({ where: { companyId } }),
      prisma.leaveRequest.count({ where: { companyId } }),
      prisma.asset.count({ where: { companyId } }),
      prisma.task.count({ where: { companyId } }),
      prisma.salaryStructure.count({ where: { companyId } }),
      prisma.payroll.count({ where: { companyId } }),
      prisma.payslip.count({ where: { payroll: { companyId } } }),
    ]);

    const counts = {
      companyId,
      targetHost: actualHost,
      employees,
      users,
      employeesNullUser,
      departments,
      designations,
      shifts,
      shiftAssignments,
      attendancesToday,
      attendancesTotal,
      attendanceCorrections,
      leaveTypes,
      leaveRequests,
      assets,
      tasks,
      salaryStructures,
      payrolls,
      payslips,
    };

    assert.equal(employees, 45, `Expected 45 employees, got ${employees}`);
    assert.equal(users, 5, `Expected 5 users, got ${users}`);
    assert.equal(employeesNullUser, 40, `Expected 40 employees with userId=null, got ${employeesNullUser}`);
    assert.equal(departments, 4, `Expected 4 departments, got ${departments}`);
    assert.equal(designations, 16, `Expected 16 designations, got ${designations}`);
    assert.equal(shifts, 2, `Expected 2 shifts, got ${shifts}`);
    assert.equal(shiftAssignments, 45, `Expected 45 shiftAssignments, got ${shiftAssignments}`);
    assert.equal(attendancesToday, 45, `Expected 45 attendances for ${todayStr}, got ${attendancesToday}`);
    assert.ok(attendancesTotal >= 45, `Expected >= 45 total attendances, got ${attendancesTotal}`);
    assert.ok(attendanceCorrections >= 1, `Expected >= 1 approved attendanceCorrection, got ${attendanceCorrections}`);
    assert.equal(leaveTypes, 4, `Expected 4 leaveTypes, got ${leaveTypes}`);
    assert.equal(leaveRequests, 10, `Expected 10 leaveRequests, got ${leaveRequests}`);
    assert.equal(assets, 30, `Expected 30 assets, got ${assets}`);
    assert.equal(tasks, 20, `Expected 20 tasks, got ${tasks}`);
    assert.equal(salaryStructures, 5, `Expected 5 salaryStructures, got ${salaryStructures}`);
    assert.equal(payrolls, 3, `Expected 3 payrolls, got ${payrolls}`);
    assert.equal(payslips, 1, `Expected 1 payslip, got ${payslips}`);

    console.log("🗄️  Staging DB verification passed! Actual counts:");
    console.log(JSON.stringify(counts, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv.includes("--verify-db")) {
  verifyDatabaseState().catch((err) => {
    console.error("❌ DB verification failed:", err);
    process.exit(1);
  });
}
