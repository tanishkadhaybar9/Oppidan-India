/**
 * ERMS Demo Data Seed Script
 *
 * Usage:
 *   cd apps/api
 *   npx tsx prisma/seed.ts
 *
 * Safety:
 *   - Fully idempotent (safe to re-run without duplicates)
 *   - Never drops or resets the database
 *   - Uses environment-based / development-only demo passwords
 */

import { config } from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcrypt";
import { PrismaClient, UserRole } from "../src/generated/prisma/client.js";
import {
  Permission,
  ROLE_METADATA,
  ROLE_PERMISSIONS,
  getRoleScope,
} from "../src/permissions/permissions.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../.env") });

let dbUrl = process.env.DATABASE_URL || "";
if (dbUrl && !dbUrl.includes("pool_timeout")) {
  dbUrl += (dbUrl.includes("?") ? "&" : "?") + "pool_timeout=30&connection_limit=1";
}

const prisma = new PrismaClient({
  ...(dbUrl ? { datasources: { db: { url: dbUrl } } } : {}),
  log: ["warn", "error"],
});

function getDemoPassword(envKey: string): string {
  const fromEnv = process.env[envKey] || process.env.DEMO_SEED_PASSWORD;
  if (fromEnv && fromEnv.trim().length > 0) return fromEnv.trim();
  if (process.env.NODE_ENV === "production") {
    throw new Error(`Missing required seed password env var: ${envKey} or DEMO_SEED_PASSWORD`);
  }
  return "PioneerDemo@2026";
}

async function hashPassword(plain: string) {
  return bcrypt.hash(plain, 12);
}

function ago(days: number, hours = 9, minutes = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

const COMPANY_NAME = "Pioneer Precision Works Pvt. Ltd.";

const IDS = {
  company: "11111111-0000-0000-0000-000000000001",

  // Departments
  deptProduction: "22220000-0000-0000-0000-000000000001",
  deptAdministration: "22220000-0000-0000-0000-000000000002",
  deptQualityControl: "22220000-0000-0000-0000-000000000003",
  deptMaintenance: "22220000-0000-0000-0000-000000000004",
  deptHR: "22220000-0000-0000-0000-000000000005",

  // Designations
  desigManagingDirector: "33330000-0000-0000-0000-000000000001",
  desigHRManager: "33330000-0000-0000-0000-000000000002",
  desigProdManager: "33330000-0000-0000-0000-000000000003",
  desigProdSupervisor: "33330000-0000-0000-0000-000000000004",
  desigCNCOperator: "33330000-0000-0000-0000-000000000005",
  desigQCInspector: "33330000-0000-0000-0000-000000000006",
  desigMaintTech: "33330000-0000-0000-0000-000000000007",
  desigAdminOfficer: "33330000-0000-0000-0000-000000000008",

  // Fixed 5 Demo Users
  userOwner: "44440000-0000-0000-0000-000000000001",
  userHR: "44440000-0000-0000-0000-000000000002",
  userSupervisor: "44440000-0000-0000-0000-000000000003",
  userManager: "44440000-0000-0000-0000-000000000004",
  userEmployee: "44440000-0000-0000-0000-000000000005",

  // Employees (5 linked to demo users + 4 scoped sample employees across departments)
  empOwner: "55550000-0000-0000-0000-000000000001",
  empHR: "55550000-0000-0000-0000-000000000002",
  empSupervisor: "55550000-0000-0000-0000-000000000003",
  empManager: "55550000-0000-0000-0000-000000000004",
  empEmployee: "55550000-0000-0000-0000-000000000005",
  empProd2: "55550000-0000-0000-0000-000000000006",
  empQC1: "55550000-0000-0000-0000-000000000007",
  empMaint1: "55550000-0000-0000-0000-000000000008",
  empAdmin1: "55550000-0000-0000-0000-000000000009",

  // Shifts
  shiftMorning: "66660000-0000-0000-0000-000000000001",
  shiftAfternoon: "66660000-0000-0000-0000-000000000002",
  shiftGeneral: "66660000-0000-0000-0000-000000000003",

  // Leave Types
  ltAnnual: "77770000-0000-0000-0000-000000000001",
  ltSick: "77770000-0000-0000-0000-000000000002",
  ltCasual: "77770000-0000-0000-0000-000000000003",

  // Assets
  asset1: "88880000-0000-0000-0000-000000000001",
  asset2: "88880000-0000-0000-0000-000000000002",
  asset3: "88880000-0000-0000-0000-000000000003",
  asset4: "88880000-0000-0000-0000-000000000004",
  asset5: "88880000-0000-0000-0000-000000000005",
};

async function seedRbacTables() {
  console.log("0️⃣  Syncing normalized Role, Permission & RolePermission tables...");

  const roleMap = new Map<UserRole, string>();
  for (const roleCode of Object.values(UserRole)) {
    const meta = ROLE_METADATA[roleCode];
    const role = await prisma.role.upsert({
      where: { code: roleCode },
      update: {
        name: meta.name,
        description: meta.description,
        scope: meta.scope,
        isSystem: true,
      },
      create: {
        code: roleCode,
        name: meta.name,
        description: meta.description,
        scope: meta.scope,
        isSystem: true,
      },
    });
    roleMap.set(roleCode, role.id);
  }

  const permMap = new Map<string, string>();
  for (const permCode of Object.values(Permission)) {
    const parts = permCode.split(":");
    const moduleName = (parts[0] || "GENERAL").toUpperCase();
    const actionName = parts.slice(1).join(":").toUpperCase() || "ACCESS";
    const perm = await prisma.permission.upsert({
      where: { code: permCode },
      update: { module: moduleName, action: actionName },
      create: {
        code: permCode,
        module: moduleName,
        action: actionName,
        description: `Permission ${permCode}`,
      },
    });
    permMap.set(permCode, perm.id);
  }

  for (const [roleCode, perms] of Object.entries(ROLE_PERMISSIONS) as Array<
    [UserRole, Permission[]]
  >) {
    const roleId = roleMap.get(roleCode);
    if (!roleId) continue;
    const scope = getRoleScope(roleCode);

    // Sync exact RolePermissions idempotently
    const targetPermIds = perms.map((p) => permMap.get(p)!).filter(Boolean);
    await prisma.rolePermission.deleteMany({
      where: { roleId, permissionId: { notIn: targetPermIds } },
    });

    for (const permissionId of targetPermIds) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId, permissionId } },
        update: { scope },
        create: { roleId, permissionId, scope },
      });
    }
  }

  return roleMap;
}

async function main() {
  console.log("🌱 Starting Pioneer Precision Works ERMS RBAC Seed...\n");

  const roleMap = await seedRbacTables();

  // ── 1. Company ─────────────────────────────────────────────────────────────
  console.log("1️⃣  Upserting demo company...");
  const company = await prisma.company.upsert({
    where: { id: IDS.company },
    update: {
      name: COMPANY_NAME,
      policies: {
        leaveRequiresHrFinalApproval: true,
        allowSupervisorAssetHandover: true,
        payrollReviewerRole: "OWNER",
      },
    },
    create: {
      id: IDS.company,
      name: COMPANY_NAME,
      email: "contact@pioneerworks.demo",
      city: "Pune",
      state: "Maharashtra",
      country: "India",
      policies: {
        leaveRequiresHrFinalApproval: true,
        allowSupervisorAssetHandover: true,
        payrollReviewerRole: "OWNER",
      },
    },
  });
  console.log(`   ✓ ${company.name} (${company.id})`);

  // ── 2. Departments ─────────────────────────────────────────────────────────
  console.log("\n2️⃣  Upserting departments...");
  const departments = [
    { id: IDS.deptProduction, name: "Production" },
    { id: IDS.deptAdministration, name: "Administration" },
    { id: IDS.deptQualityControl, name: "Quality Control" },
    { id: IDS.deptMaintenance, name: "Maintenance" },
    { id: IDS.deptHR, name: "Human Resources" },
  ];
  for (const d of departments) {
    await prisma.department.upsert({
      where: { id: d.id },
      update: { name: d.name },
      create: { id: d.id, name: d.name, companyId: IDS.company, status: "ACTIVE" },
    });
  }

  // ── 3. Designations ────────────────────────────────────────────────────────
  console.log("3️⃣  Upserting designations...");
  const designations = [
    { id: IDS.desigManagingDirector, name: "Managing Director" },
    { id: IDS.desigHRManager, name: "HR Administrator" },
    { id: IDS.desigProdManager, name: "Production Manager" },
    { id: IDS.desigProdSupervisor, name: "Production Supervisor" },
    { id: IDS.desigCNCOperator, name: "CNC Machine Operator" },
    { id: IDS.desigQCInspector, name: "Quality Control Inspector" },
    { id: IDS.desigMaintTech, name: "Maintenance Technician" },
    { id: IDS.desigAdminOfficer, name: "Administrative Officer" },
  ];
  for (const d of designations) {
    await prisma.designation.upsert({
      where: { id: d.id },
      update: { name: d.name },
      create: { id: d.id, name: d.name, companyId: IDS.company, status: "ACTIVE" },
    });
  }

  // ── 4. Five Fixed Demo Users + Linked Employee Profiles ────────────────────
  console.log("\n4️⃣  Upserting the 5 fixed demo users & employees...");
  const fixedUsers = [
    {
      userId: IDS.userOwner,
      empId: IDS.empOwner,
      name: "Jayesh Chaudhari",
      email: "jayesh.chaudhari@pioneerworks.demo",
      password: getDemoPassword("DEMO_OWNER_PASSWORD"),
      role: UserRole.OWNER,
      deptId: IDS.deptAdministration,
      desigId: IDS.desigManagingDirector,
      empCode: "PPW-0001",
      joiningDays: 800,
    },
    {
      userId: IDS.userHR,
      empId: IDS.empHR,
      name: "Priya Sharma",
      email: "priya.sharma@pioneerworks.demo",
      password: getDemoPassword("DEMO_HR_PASSWORD"),
      role: UserRole.HR_ADMIN,
      deptId: IDS.deptHR,
      desigId: IDS.desigHRManager,
      empCode: "PPW-0002",
      joiningDays: 600,
    },
    {
      userId: IDS.userSupervisor,
      empId: IDS.empSupervisor,
      name: "Amit Patil",
      email: "amit.patil@pioneerworks.demo",
      password: getDemoPassword("DEMO_SUPERVISOR_PASSWORD"),
      role: UserRole.SUPERVISOR,
      deptId: IDS.deptProduction,
      desigId: IDS.desigProdSupervisor,
      empCode: "PPW-0003",
      joiningDays: 450,
    },
    {
      userId: IDS.userManager,
      empId: IDS.empManager,
      name: "Sneha Kulkarni",
      email: "sneha.kulkarni@pioneerworks.demo",
      password: getDemoPassword("DEMO_MANAGER_PASSWORD"),
      role: UserRole.DEPARTMENT_MANAGER,
      deptId: IDS.deptProduction,
      desigId: IDS.desigProdManager,
      empCode: "PPW-0004",
      joiningDays: 500,
    },
    {
      userId: IDS.userEmployee,
      empId: IDS.empEmployee,
      name: "Rahul Deshmukh",
      email: "rahul.deshmukh@pioneerworks.demo",
      password: getDemoPassword("DEMO_EMPLOYEE_PASSWORD"),
      role: UserRole.EMPLOYEE,
      deptId: IDS.deptProduction,
      desigId: IDS.desigCNCOperator,
      empCode: "PPW-0005",
      joiningDays: 300,
    },
  ];

  for (const u of fixedUsers) {
    const hash = await hashPassword(u.password);
    const roleId = roleMap.get(u.role) ?? null;

    await prisma.user.upsert({
      where: { email: u.email },
      update: {
        name: u.name,
        role: u.role,
        roleId,
        status: "ACTIVE",
        companyId: IDS.company,
      },
      create: {
        id: u.userId,
        name: u.name,
        email: u.email,
        passwordHash: hash,
        role: u.role,
        roleId,
        status: "ACTIVE",
        companyId: IDS.company,
      },
    });

    const userRecord = await prisma.user.findUniqueOrThrow({ where: { email: u.email } });

    await prisma.employee.upsert({
      where: { companyId_email: { companyId: IDS.company, email: u.email } },
      update: {
        name: u.name,
        userId: userRecord.id,
        role: u.role,
        departmentId: u.deptId,
        designationId: u.desigId,
        status: "ACTIVE",
      },
      create: {
        id: u.empId,
        companyId: IDS.company,
        userId: userRecord.id,
        name: u.name,
        email: u.email,
        employeeCode: u.empCode,
        role: u.role,
        status: "ACTIVE",
        departmentId: u.deptId,
        designationId: u.desigId,
        joiningDate: ago(u.joiningDays),
      },
    });

    const empRecord = await prisma.employee.findUniqueOrThrow({
      where: { companyId_email: { companyId: IDS.company, email: u.email } },
    });

    await prisma.departmentMembership.upsert({
      where: {
        departmentId_employeeId: {
          departmentId: u.deptId,
          employeeId: empRecord.id,
        },
      },
      update: {
        role: u.role === UserRole.DEPARTMENT_MANAGER ? "MANAGER" : "MEMBER",
        isPrimary: true,
      },
      create: {
        companyId: IDS.company,
        departmentId: u.deptId,
        employeeId: empRecord.id,
        role: u.role === UserRole.DEPARTMENT_MANAGER ? "MANAGER" : "MEMBER",
        isPrimary: true,
      },
    });

    console.log(`   ✓ ${u.name} (${u.email}) -> ${u.role}`);
  }

  // Additional sample employees across departments for scope isolation testing
  const extraEmployees = [
    {
      id: IDS.empProd2,
      code: "PPW-0006",
      name: "Vikram Jadhav",
      email: "vikram.jadhav@pioneerworks.demo",
      deptId: IDS.deptProduction,
      desigId: IDS.desigCNCOperator,
      supEmail: "amit.patil@pioneerworks.demo",
    },
    {
      id: IDS.empQC1,
      code: "PPW-0007",
      name: "Meera Joshi",
      email: "meera.joshi@pioneerworks.demo",
      deptId: IDS.deptQualityControl,
      desigId: IDS.desigQCInspector,
      supEmail: null,
    },
    {
      id: IDS.empMaint1,
      code: "PPW-0008",
      name: "Suresh Shinde",
      email: "suresh.shinde@pioneerworks.demo",
      deptId: IDS.deptMaintenance,
      desigId: IDS.desigMaintTech,
      supEmail: null,
    },
    {
      id: IDS.empAdmin1,
      code: "PPW-0009",
      name: "Neha Gokhale",
      email: "neha.gokhale@pioneerworks.demo",
      deptId: IDS.deptAdministration,
      desigId: IDS.desigAdminOfficer,
      supEmail: null,
    },
  ];

  for (const e of extraEmployees) {
    await prisma.employee.upsert({
      where: { companyId_email: { companyId: IDS.company, email: e.email } },
      update: { name: e.name, departmentId: e.deptId, designationId: e.desigId },
      create: {
        id: e.id,
        companyId: IDS.company,
        name: e.name,
        email: e.email,
        employeeCode: e.code,
        role: "EMPLOYEE",
        status: "ACTIVE",
        departmentId: e.deptId,
        designationId: e.desigId,
        joiningDate: ago(200),
      },
    });
  }

  // ── 5. Organizational Scope Links (Manager -> Dept, Supervisor -> Team) ────
  console.log("\n5️⃣  Configuring department manager & supervision hierarchy...");
  const snehaEmp = await prisma.employee.findUniqueOrThrow({
    where: { companyId_email: { companyId: IDS.company, email: "sneha.kulkarni@pioneerworks.demo" } },
  });
  const amitEmp = await prisma.employee.findUniqueOrThrow({
    where: { companyId_email: { companyId: IDS.company, email: "amit.patil@pioneerworks.demo" } },
  });
  const rahulEmp = await prisma.employee.findUniqueOrThrow({
    where: { companyId_email: { companyId: IDS.company, email: "rahul.deshmukh@pioneerworks.demo" } },
  });
  const vikramEmp = await prisma.employee.findUniqueOrThrow({
    where: { companyId_email: { companyId: IDS.company, email: "vikram.jadhav@pioneerworks.demo" } },
  });

  // Assign Sneha Kulkarni as Production Department Manager
  await prisma.department.update({
    where: { id: IDS.deptProduction },
    data: { managerId: snehaEmp.id },
  });

  // Assign Amit Patil to report to Sneha Kulkarni, and Rahul Deshmukh + Vikram Jadhav to report to Amit Patil
  await prisma.employee.update({
    where: { id: amitEmp.id },
    data: { supervisorId: snehaEmp.id },
  });
  await prisma.employee.update({
    where: { id: rahulEmp.id },
    data: { supervisorId: amitEmp.id },
  });
  await prisma.employee.update({
    where: { id: vikramEmp.id },
    data: { supervisorId: amitEmp.id },
  });

  // ── 6. Shifts & Assignments ────────────────────────────────────────────────
  console.log("6️⃣  Upserting shifts & assignments...");
  const shifts = [
    {
      id: IDS.shiftMorning,
      name: "Production Morning Shift",
      code: "PPW-MORN",
      startTime: "08:00",
      endTime: "17:00",
    },
    {
      id: IDS.shiftAfternoon,
      name: "Production Afternoon Shift",
      code: "PPW-AFTN",
      startTime: "14:00",
      endTime: "23:00",
    },
    {
      id: IDS.shiftGeneral,
      name: "General Office Shift",
      code: "PPW-GEN",
      startTime: "09:30",
      endTime: "18:30",
    },
  ];
  for (const s of shifts) {
    await prisma.shift.upsert({
      where: { companyId_code: { companyId: IDS.company, code: s.code } },
      update: {},
      create: {
        id: s.id,
        companyId: IDS.company,
        name: s.name,
        code: s.code,
        startTime: s.startTime,
        endTime: s.endTime,
        breakDurationMinutes: 60,
        gracePeriodMinutes: 10,
        workingDays: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"],
        status: "ACTIVE",
      },
    });
  }

  const shiftMap = [
    { empId: amitEmp.id, shiftId: IDS.shiftMorning },
    { empId: snehaEmp.id, shiftId: IDS.shiftMorning },
    { empId: rahulEmp.id, shiftId: IDS.shiftMorning },
    { empId: vikramEmp.id, shiftId: IDS.shiftMorning },
  ];
  for (const sa of shiftMap) {
    const exists = await prisma.shiftAssignment.findFirst({
      where: { companyId: IDS.company, employeeId: sa.empId },
    });
    if (!exists) {
      await prisma.shiftAssignment.create({
        data: {
          companyId: IDS.company,
          employeeId: sa.empId,
          shiftId: sa.shiftId,
          effectiveFrom: ago(180),
        },
      });
    }
  }

  // ── 7. Leave Types & Balances ──────────────────────────────────────────────
  console.log("7️⃣  Upserting leave types & balances...");
  const leaveTypes = [
    { id: IDS.ltAnnual, name: "Annual Leave", code: "AL", maxDays: 18 },
    { id: IDS.ltSick, name: "Sick Leave", code: "SL", maxDays: 10 },
    { id: IDS.ltCasual, name: "Casual Leave", code: "CL", maxDays: 7 },
  ];
  for (const lt of leaveTypes) {
    await prisma.leaveType.upsert({
      where: { companyId_code: { companyId: IDS.company, code: lt.code } },
      update: {},
      create: {
        id: lt.id,
        companyId: IDS.company,
        name: lt.name,
        code: lt.code,
        paid: true,
        maximumDays: lt.maxDays,
        requiresApproval: true,
        allowHalfDay: true,
        minimumNoticeDays: lt.code === "SL" ? 0 : 1,
        status: "ACTIVE",
      },
    });
  }

  const allEmps = await prisma.employee.findMany({
    where: { companyId: IDS.company },
    select: { id: true },
  });
  const allLts = await prisma.leaveType.findMany({
    where: { companyId: IDS.company },
    select: { id: true, maximumDays: true },
  });
  const periodStart = new Date("2026-01-01");
  const periodEnd = new Date("2026-12-31");

  await prisma.leaveBalance.createMany({
    data: allEmps.flatMap((e) =>
      allLts.map((lt) => ({
        companyId: IDS.company,
        employeeId: e.id,
        leaveTypeId: lt.id,
        periodStart,
        periodEnd,
        allocatedDays: lt.maximumDays,
        usedDays: 0,
        pendingDays: 0,
      }))
    ),
    skipDuplicates: true,
  });

  // ── 8. Assets ──────────────────────────────────────────────────────────────
  console.log("8️⃣  Upserting demo assets...");
  const assets = [
    {
      id: IDS.asset1,
      code: "PPW-AST-001",
      name: "Mitutoyo Digital Vernier Caliper",
      category: "OTHER",
      status: "ASSIGNED",
      assignedEmployeeId: rahulEmp.id,
    },
    {
      id: IDS.asset2,
      code: "PPW-AST-002",
      name: "Industrial Rugged Tablet",
      category: "TABLET",
      status: "ASSIGNED",
      assignedEmployeeId: amitEmp.id,
    },
    {
      id: IDS.asset3,
      code: "PPW-AST-003",
      name: "CNC Calibration Gauge Kit",
      category: "OTHER",
      status: "AVAILABLE",
      assignedEmployeeId: null,
    },
    {
      id: IDS.asset4,
      code: "PPW-AST-004",
      name: "Dell Latitude 5540",
      category: "LAPTOP",
      status: "ASSIGNED",
      assignedEmployeeId: snehaEmp.id,
    },
    {
      id: IDS.asset5,
      code: "PPW-AST-005",
      name: "QC Laser Micrometer",
      category: "OTHER",
      status: "ASSIGNED",
      assignedEmployeeId: IDS.empQC1,
    },
  ];
  for (const a of assets) {
    await prisma.asset.upsert({
      where: { companyId_assetCode: { companyId: IDS.company, assetCode: a.code } },
      update: {},
      create: {
        id: a.id,
        companyId: IDS.company,
        assetCode: a.code,
        name: a.name,
        category: a.category as any,
        condition: "GOOD",
        status: a.status as any,
        assignedEmployeeId: a.assignedEmployeeId ?? undefined,
      },
    });
  }

  // ── 9. Tasks ───────────────────────────────────────────────────────────────
  console.log("9️⃣  Upserting sample tasks...");
  const tasks = [
    {
      code: "TSK-2026-0001",
      title: "CNC Milling Batch #42 Setup & Tolerance Check",
      deptId: IDS.deptProduction,
      empId: rahulEmp.id,
      status: "IN_PROGRESS",
      priority: "HIGH",
    },
    {
      code: "TSK-2026-0002",
      title: "ISO-9001 Quality Audit Checklist Review",
      deptId: IDS.deptQualityControl,
      empId: IDS.empQC1,
      status: "TO_DO",
      priority: "MEDIUM",
    },
  ];
  for (const t of tasks) {
    await prisma.task.upsert({
      where: { companyId_taskCode: { companyId: IDS.company, taskCode: t.code } },
      update: {},
      create: {
        companyId: IDS.company,
        taskCode: t.code,
        title: t.title,
        departmentId: t.deptId,
        assignedEmployeeId: t.empId,
        status: t.status as any,
        priority: t.priority as any,
        progress: t.status === "IN_PROGRESS" ? 50 : 0,
      },
    });
  }

  // ── 10. Salary Structure & Finalized Payslip for Rahul ────────────────────
  console.log("🔟  Upserting sample salary & payslip for Rahul...");
  const existingSal = await prisma.salaryStructure.findFirst({
    where: { companyId: IDS.company, employeeId: rahulEmp.id, status: "ACTIVE" },
  });
  if (!existingSal) {
    await prisma.salaryStructure.create({
      data: {
        companyId: IDS.company,
        employeeId: rahulEmp.id,
        basicSalary: 28000,
        hra: 11200,
        conveyance: 2000,
        medical: 1500,
        special: 2300,
        grossSalary: 45000,
        pfDeduction: 1800,
        ptDeduction: 200,
        tdsDeduction: 0,
        totalDeductions: 2000,
        netSalary: 43000,
        status: "ACTIVE",
      },
    });
  }

  const existingPayroll = await prisma.payroll.findUnique({
    where: {
      companyId_employeeId_month_year: {
        companyId: IDS.company,
        employeeId: rahulEmp.id,
        month: 11,
        year: 2026,
      },
    },
  });
  if (!existingPayroll) {
    const payroll = await prisma.payroll.create({
      data: {
        companyId: IDS.company,
        payrollCode: "PAY-2026-11-0001",
        employeeId: rahulEmp.id,
        departmentId: IDS.deptProduction,
        month: 11,
        year: 2026,
        status: "PAID",
        basicSalary: 28000,
        hra: 11200,
        conveyance: 2000,
        medical: 1500,
        special: 2300,
        grossSalary: 45000,
        pfDeduction: 1800,
        ptDeduction: 200,
        totalDeductions: 2000,
        netSalary: 43000,
        totalWorkingDays: 22,
        presentDays: 22,
        paymentDate: new Date("2026-11-30"),
      },
    });
    await prisma.payslip.create({
      data: {
        payrollId: payroll.id,
        payslipNumber: "PS-2026-11-0001",
      },
    });
  }

  // ── 11. Attendance Settings ────────────────────────────────────────────────
  await prisma.companyAttendanceSetting.upsert({
    where: { companyId: IDS.company },
    update: {},
    create: {
      companyId: IDS.company,
      timezone: "Asia/Kolkata",
      gracePeriodMinutes: 10,
      defaultBreakMinutes: 60,
      workingDays: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"],
    },
  });

  console.log("\n✅ Pioneer Precision Works seed completed idempotently!\n");
  console.log("   Company: Pioneer Precision Works Pvt. Ltd.");
  console.log("   OWNER:              jayesh.chaudhari@pioneerworks.demo");
  console.log("   HR_ADMIN:           priya.sharma@pioneerworks.demo");
  console.log("   SUPERVISOR:         amit.patil@pioneerworks.demo");
  console.log("   DEPARTMENT_MANAGER: sneha.kulkarni@pioneerworks.demo");
  console.log("   EMPLOYEE:           rahul.deshmukh@pioneerworks.demo\n");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
