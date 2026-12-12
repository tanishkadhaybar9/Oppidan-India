/**
 * Pioneer Precision Works Pvt. Ltd. — Complete Realistic ERMS Demo Seed Script
 *
 * Usage (Staging / Separate Test DB — Recommended):
 *   cd apps/api
 *   SEED_DATABASE_URL="postgresql://user:pass@localhost:5432/erms_staging" npm run prisma:seed:pioneer
 *
 * Safety Guarantees:
 *   - Refuses to run against remote/production databases (e.g. Neon/Render) unless
 *     explicitly confirmed via `--confirm-live` or `ALLOW_LIVE_SEED=true`.
 *   - Fully idempotent: safe to run multiple times without creating duplicates.
 *   - Never deletes, resets, truncates, or overwrites existing records or passwords.
 *   - Preserves existing records: Jayesh Chaudhari, Payal Sharma, Aarav Test,
 *     existing 4 departments, and existing 4 designations.
 */

import { config } from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcrypt";
import {
  PrismaClient,
  UserRole,
  AssetCategory,
  AssetStatus,
  AssetCondition,
  TaskPriority,
  TaskStatus,
} from "../src/generated/prisma/client.js";
import {
  Permission,
  ROLE_METADATA,
  ROLE_PERMISSIONS,
  getRoleScope,
} from "../src/permissions/permissions.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../.env") });

const rawDbUrl = (process.env.SEED_DATABASE_URL || process.env.DATABASE_URL || "").trim();
if (!rawDbUrl) {
  throw new Error("Missing SEED_DATABASE_URL or DATABASE_URL environment variable.");
}

// Production / Remote DB Guard
const parsedDbUrl = new URL(rawDbUrl);
const isRemoteHost =
  parsedDbUrl.hostname.includes("neon.tech") ||
  parsedDbUrl.hostname.includes("render.com") ||
  parsedDbUrl.hostname.includes("amazonaws.com") ||
  parsedDbUrl.hostname.includes("supabase.co");

const hasLiveConfirmation =
  process.argv.includes("--confirm-live") || process.env.ALLOW_LIVE_SEED === "true";

if (isRemoteHost && !hasLiveConfirmation && process.env.DRY_RUN !== "true") {
  console.error(
    `\n🛑 SAFETY BLOCK: Target database host "${parsedDbUrl.hostname}" appears to be a live/remote database.\n` +
      `   To test safely against a separate staging/dev database, set:\n` +
      `     SEED_DATABASE_URL="postgresql://..." npm run prisma:seed:pioneer\n\n` +
      `   If you have taken a backup and explicitly want to seed this database, pass:\n` +
      `     npm run prisma:seed:pioneer -- --confirm-live\n`
  );
  process.exit(1);
}

let dbUrl = rawDbUrl;
if (!dbUrl.includes("pool_timeout")) {
  dbUrl += (dbUrl.includes("?") ? "&" : "?") + "pool_timeout=30&connection_limit=1";
}

const prisma = new PrismaClient({
  datasources: { db: { url: dbUrl } },
  log: ["warn", "error"],
});

export const COMPANY_NAME = "Pioneer Precision Works Pvt. Ltd.";

export const PRIMARY_LOGIN_EMAILS = new Set<string>([
  "jayesh.chaudhari@pioneerworks.demo",
  "payal.sharma@pioneerworks.demo",
  "amit.patil@pioneerworks.demo",
  "sneha.kulkarni@pioneerworks.demo",
  "rahul.deshmukh@pioneerworks.demo",
]);

function getDemoPassword(envKey: string): string {
  const fromEnv = process.env[envKey] || process.env.DEMO_SEED_PASSWORD;
  if (fromEnv && fromEnv.trim().length > 0) return fromEnv.trim();
  if (process.env.NODE_ENV === "production") {
    throw new Error(`Missing required seed password env var: ${envKey} or DEMO_SEED_PASSWORD`);
  }
  return "PioneerDemo@2026";
}

async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

function formatDateYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(base: Date, delta: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + delta);
  return d;
}

function atLocalTime(base: Date, hours: number, minutes = 0): Date {
  const d = new Date(base);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

// ---------------------------------------------------------------------------
// 1. CANONICAL DATASET DEFINITIONS (45 Employees, 30 Assets, 20 Tasks)
// ---------------------------------------------------------------------------

export interface SeedEmployeeSpec {
  code: string;
  name: string;
  email: string;
  role: UserRole;
  department: "Operations" | "Engineering" | "Finance" | "Human Resources";
  designation: string;
  phone: string;
  supervisorEmail?: string;
  shift: "DAY" | "NIGHT";
  joiningDaysAgo: number;
  passwordEnvKey?: string;
  preserveExistingOnly?: boolean;
}

export const EMPLOYEE_ROSTER: SeedEmployeeSpec[] = [
  // ── 1 OWNER (Existing) ────────────────────────────────────────────────────
  {
    code: "EMP-0001",
    name: "Jayesh Chaudhari",
    email: "jayesh.chaudhari@pioneerworks.demo",
    role: UserRole.OWNER,
    department: "Operations",
    designation: "Managing Director",
    phone: "+91-98200-10001",
    shift: "DAY",
    joiningDaysAgo: 900,
    passwordEnvKey: "DEMO_OWNER_PASSWORD",
    preserveExistingOnly: true,
  },

  // ── 2 HR_ADMIN (Payal Existing + Kavita Rao) ──────────────────────────────
  {
    code: "EMP007",
    name: "Payal Sharma",
    email: "payal.sharma@pioneerworks.demo",
    role: UserRole.HR_ADMIN,
    department: "Human Resources",
    designation: "HR Manager",
    phone: "+91-98200-10002",
    shift: "DAY",
    joiningDaysAgo: 700,
    passwordEnvKey: "DEMO_HR_PASSWORD",
    preserveExistingOnly: true,
  },
  {
    code: "PPW-0003",
    name: "Kavita Rao",
    email: "kavita.rao@pioneerworks.demo",
    role: UserRole.HR_ADMIN,
    department: "Human Resources",
    designation: "HR Executive",
    phone: "+91-98200-10003",
    supervisorEmail: "neha.kulkarni@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 520,
    passwordEnvKey: "DEMO_HR_PASSWORD",
  },

  // ── 4 DEPARTMENT_MANAGER (1 per Department) ───────────────────────────────
  {
    code: "PPW-0004",
    name: "Sneha Kulkarni",
    email: "sneha.kulkarni@pioneerworks.demo",
    role: UserRole.DEPARTMENT_MANAGER,
    department: "Operations",
    designation: "Production Manager",
    phone: "+91-98200-10004",
    supervisorEmail: "jayesh.chaudhari@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 620,
    passwordEnvKey: "DEMO_MANAGER_PASSWORD",
  },
  {
    code: "PPW-0005",
    name: "Ananya Mehta",
    email: "ananya.mehta@pioneerworks.demo",
    role: UserRole.DEPARTMENT_MANAGER,
    department: "Engineering",
    designation: "Engineering Manager",
    phone: "+91-98200-10005",
    supervisorEmail: "jayesh.chaudhari@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 610,
    passwordEnvKey: "DEMO_MANAGER_PASSWORD",
  },
  {
    code: "PPW-0006",
    name: "Aditi Shah",
    email: "aditi.shah@pioneerworks.demo",
    role: UserRole.DEPARTMENT_MANAGER,
    department: "Finance",
    designation: "Finance Manager",
    phone: "+91-98200-10006",
    supervisorEmail: "jayesh.chaudhari@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 605,
    passwordEnvKey: "DEMO_MANAGER_PASSWORD",
  },
  {
    code: "PPW-0007",
    name: "Neha Kulkarni",
    email: "neha.kulkarni@pioneerworks.demo",
    role: UserRole.DEPARTMENT_MANAGER,
    department: "Human Resources",
    designation: "HR Manager",
    phone: "+91-98200-10007",
    supervisorEmail: "jayesh.chaudhari@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 590,
    passwordEnvKey: "DEMO_MANAGER_PASSWORD",
  },

  // ── 2 SUPERVISOR (Amit Patil + Vikram Jadhav) ─────────────────────────────
  {
    code: "PPW-0008",
    name: "Amit Patil",
    email: "amit.patil@pioneerworks.demo",
    role: UserRole.SUPERVISOR,
    department: "Operations",
    designation: "Production Supervisor",
    phone: "+91-98200-10008",
    supervisorEmail: "sneha.kulkarni@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 540,
    passwordEnvKey: "DEMO_SUPERVISOR_PASSWORD",
  },
  {
    code: "PPW-0009",
    name: "Vikram Jadhav",
    email: "vikram.jadhav@pioneerworks.demo",
    role: UserRole.SUPERVISOR,
    department: "Operations",
    designation: "Production Supervisor",
    phone: "+91-98200-10009",
    supervisorEmail: "sneha.kulkarni@pioneerworks.demo",
    shift: "NIGHT",
    joiningDaysAgo: 510,
    passwordEnvKey: "DEMO_SUPERVISOR_PASSWORD",
  },

  // ── 36 EMPLOYEE (Including Existing Aarav Test & Primary Rahul Deshmukh) ──
  // Operations (20 employees -> total 23 in Operations)
  {
    code: "QA-2026-001",
    name: "Aarav Test",
    email: "aarav.test@example.com",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Production Associate",
    phone: "+91-98200-10010",
    supervisorEmail: "amit.patil@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 120,
    passwordEnvKey: "DEMO_EMPLOYEE_PASSWORD",
    preserveExistingOnly: true,
  },
  {
    code: "PPW-0011",
    name: "Rahul Deshmukh",
    email: "rahul.deshmukh@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Production Associate",
    phone: "+91-98200-10011",
    supervisorEmail: "amit.patil@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 420,
    passwordEnvKey: "DEMO_EMPLOYEE_PASSWORD",
  },
  {
    code: "PPW-0012",
    name: "Suresh Pawar",
    email: "suresh.pawar@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Production Associate",
    phone: "+91-98200-10012",
    supervisorEmail: "amit.patil@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 410,
  },
  {
    code: "PPW-0013",
    name: "Kunal Shinde",
    email: "kunal.shinde@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Production Associate",
    phone: "+91-98200-10013",
    supervisorEmail: "amit.patil@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 395,
  },
  {
    code: "PPW-0014",
    name: "Nikhil Patil",
    email: "nikhil.patil@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Production Associate",
    phone: "+91-98200-10014",
    supervisorEmail: "amit.patil@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 380,
  },
  {
    code: "PPW-0015",
    name: "Aditya More",
    email: "aditya.more@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Quality Engineer",
    phone: "+91-98200-10015",
    supervisorEmail: "amit.patil@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 370,
  },
  {
    code: "PPW-0016",
    name: "Manish Yadav",
    email: "manish.yadav@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Production Associate",
    phone: "+91-98200-10016",
    supervisorEmail: "amit.patil@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 360,
  },
  {
    code: "PPW-0017",
    name: "Rohit Gaikwad",
    email: "rohit.gaikwad@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Production Associate",
    phone: "+91-98200-10017",
    supervisorEmail: "amit.patil@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 350,
  },
  {
    code: "PPW-0018",
    name: "Akash Joshi",
    email: "akash.joshi@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Maintenance Engineer",
    phone: "+91-98200-10018",
    supervisorEmail: "amit.patil@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 340,
  },
  {
    code: "PPW-0019",
    name: "Prasad Kulkarni",
    email: "prasad.kulkarni@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Maintenance Engineer",
    phone: "+91-98200-10019",
    supervisorEmail: "amit.patil@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 330,
  },
  {
    code: "PPW-0020",
    name: "Aniket Deshmukh",
    email: "aniket.deshmukh@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Operations Executive",
    phone: "+91-98200-10020",
    supervisorEmail: "amit.patil@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 320,
  },
  {
    code: "PPW-0021",
    name: "Omkar Chavan",
    email: "omkar.chavan@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Store Assistant",
    phone: "+91-98200-10021",
    supervisorEmail: "amit.patil@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 310,
  },
  {
    code: "PPW-0022",
    name: "Tejas Shinde",
    email: "tejas.shinde@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Production Associate",
    phone: "+91-98200-10022",
    supervisorEmail: "vikram.jadhav@pioneerworks.demo",
    shift: "NIGHT",
    joiningDaysAgo: 300,
  },
  {
    code: "PPW-0023",
    name: "Sanket Pawar",
    email: "sanket.pawar@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Production Associate",
    phone: "+91-98200-10023",
    supervisorEmail: "vikram.jadhav@pioneerworks.demo",
    shift: "NIGHT",
    joiningDaysAgo: 290,
  },
  {
    code: "PPW-0024",
    name: "Abhishek More",
    email: "abhishek.more@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Quality Engineer",
    phone: "+91-98200-10024",
    supervisorEmail: "vikram.jadhav@pioneerworks.demo",
    shift: "NIGHT",
    joiningDaysAgo: 280,
  },
  {
    code: "PPW-0025",
    name: "Ganesh Patil",
    email: "ganesh.patil@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Production Associate",
    phone: "+91-98200-10025",
    supervisorEmail: "vikram.jadhav@pioneerworks.demo",
    shift: "NIGHT",
    joiningDaysAgo: 270,
  },
  {
    code: "PPW-0026",
    name: "Mayur Kamble",
    email: "mayur.kamble@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Production Associate",
    phone: "+91-98200-10026",
    supervisorEmail: "vikram.jadhav@pioneerworks.demo",
    shift: "NIGHT",
    joiningDaysAgo: 260,
  },
  {
    code: "PPW-0027",
    name: "Rutuja Sawant",
    email: "rutuja.sawant@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Quality Engineer",
    phone: "+91-98200-10027",
    supervisorEmail: "vikram.jadhav@pioneerworks.demo",
    shift: "NIGHT",
    joiningDaysAgo: 250,
  },
  {
    code: "PPW-0028",
    name: "Swapnil Bhosale",
    email: "swapnil.bhosale@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Maintenance Engineer",
    phone: "+91-98200-10028",
    supervisorEmail: "vikram.jadhav@pioneerworks.demo",
    shift: "NIGHT",
    joiningDaysAgo: 240,
  },
  {
    code: "PPW-0029",
    name: "Sagar Kulkarni",
    email: "sagar.kulkarni@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Operations",
    designation: "Operations Executive",
    phone: "+91-98200-10029",
    supervisorEmail: "vikram.jadhav@pioneerworks.demo",
    shift: "NIGHT",
    joiningDaysAgo: 230,
  },

  // Human Resources (2 employees -> total 5 in HR)
  {
    code: "PPW-0030",
    name: "Rohan Desai",
    email: "rohan.desai@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Human Resources",
    designation: "HR Executive",
    phone: "+91-98200-10030",
    supervisorEmail: "neha.kulkarni@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 220,
  },
  {
    code: "PPW-0031",
    name: "Pooja Nair",
    email: "pooja.nair@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Human Resources",
    designation: "HR Executive",
    phone: "+91-98200-10031",
    supervisorEmail: "neha.kulkarni@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 210,
  },

  // Engineering (8 employees -> total 9 in Engineering)
  {
    code: "PPW-0032",
    name: "Siddharth Kulkarni",
    email: "siddharth.kulkarni@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Engineering",
    designation: "Senior Software Engineer",
    phone: "+91-98200-10032",
    supervisorEmail: "ananya.mehta@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 400,
  },
  {
    code: "PPW-0033",
    name: "Ritesh Shah",
    email: "ritesh.shah@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Engineering",
    designation: "Senior Software Engineer",
    phone: "+91-98200-10033",
    supervisorEmail: "ananya.mehta@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 385,
  },
  {
    code: "PPW-0034",
    name: "Isha Desai",
    email: "isha.desai@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Engineering",
    designation: "Software Engineer",
    phone: "+91-98200-10034",
    supervisorEmail: "ananya.mehta@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 310,
  },
  {
    code: "PPW-0035",
    name: "Arjun Nair",
    email: "arjun.nair@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Engineering",
    designation: "Software Engineer",
    phone: "+91-98200-10035",
    supervisorEmail: "ananya.mehta@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 295,
  },
  {
    code: "PPW-0036",
    name: "Varun Joshi",
    email: "varun.joshi@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Engineering",
    designation: "Software Engineer",
    phone: "+91-98200-10036",
    supervisorEmail: "ananya.mehta@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 275,
  },
  {
    code: "PPW-0037",
    name: "Meera Kulkarni",
    email: "meera.kulkarni@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Engineering",
    designation: "Software Engineer",
    phone: "+91-98200-10037",
    supervisorEmail: "ananya.mehta@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 255,
  },
  {
    code: "PPW-0038",
    name: "Dev Malhotra",
    email: "dev.malhotra@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Engineering",
    designation: "Software Engineer",
    phone: "+91-98200-10038",
    supervisorEmail: "ananya.mehta@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 235,
  },
  {
    code: "PPW-0039",
    name: "Tanvi Gokhale",
    email: "tanvi.gokhale@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Engineering",
    designation: "Software Engineer",
    phone: "+91-98200-10039",
    supervisorEmail: "ananya.mehta@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 195,
  },

  // Finance (6 employees -> total 7 in Finance)
  {
    code: "PPW-0040",
    name: "Nisha Mehta",
    email: "nisha.mehta@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Finance",
    designation: "Accountant",
    phone: "+91-98200-10040",
    supervisorEmail: "aditi.shah@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 345,
  },
  {
    code: "PPW-0041",
    name: "Harsh Vora",
    email: "harsh.vora@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Finance",
    designation: "Accountant",
    phone: "+91-98200-10041",
    supervisorEmail: "aditi.shah@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 315,
  },
  {
    code: "PPW-0042",
    name: "Snehal Patil",
    email: "snehal.patil@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Finance",
    designation: "Finance Executive",
    phone: "+91-98200-10042",
    supervisorEmail: "aditi.shah@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 285,
  },
  {
    code: "PPW-0043",
    name: "Akshay Desai",
    email: "akshay.desai@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Finance",
    designation: "Finance Executive",
    phone: "+91-98200-10043",
    supervisorEmail: "aditi.shah@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 245,
  },
  {
    code: "PPW-0044",
    name: "Priya Nair",
    email: "priya.nair@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Finance",
    designation: "Accountant",
    phone: "+91-98200-10044",
    supervisorEmail: "aditi.shah@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 215,
  },
  {
    code: "PPW-0045",
    name: "Kalyani Joshi",
    email: "kalyani.joshi@pioneerworks.demo",
    role: UserRole.EMPLOYEE,
    department: "Finance",
    designation: "Finance Executive",
    phone: "+91-98200-10045",
    supervisorEmail: "aditi.shah@pioneerworks.demo",
    shift: "DAY",
    joiningDaysAgo: 185,
  },
];

// ── 30 Demo Assets (Exact specification) ────────────────────────────────────
export interface SeedAssetSpec {
  code: string;
  name: string;
  category: AssetCategory;
  brand: string;
  model: string;
  purchaseCost: number;
  purchaseDaysAgo: number;
  condition: AssetCondition;
  status: AssetStatus;
  assignedEmail?: string;
  locationNote: string;
}

export const ASSET_CATALOG: SeedAssetSpec[] = [
  // IT Equipment (15): Dell Latitude Laptop x5, HP ProBook x3, Desktop Workstation x2, Dell Monitor x2, Keyboard & Mouse Set x2, Barcode Scanner x1
  { code: "PPW-AST-001", name: "Dell Latitude Laptop #1", category: AssetCategory.LAPTOP, brand: "Dell", model: "Latitude 5440", purchaseCost: 82000, purchaseDaysAgo: 400, condition: AssetCondition.EXCELLENT, status: AssetStatus.ASSIGNED, assignedEmail: "sneha.kulkarni@pioneerworks.demo", locationNote: "Operations Wing" },
  { code: "PPW-AST-002", name: "Dell Latitude Laptop #2", category: AssetCategory.LAPTOP, brand: "Dell", model: "Latitude 5440", purchaseCost: 82000, purchaseDaysAgo: 390, condition: AssetCondition.EXCELLENT, status: AssetStatus.ASSIGNED, assignedEmail: "ananya.mehta@pioneerworks.demo", locationNote: "Engineering Bay" },
  { code: "PPW-AST-003", name: "Dell Latitude Laptop #3", category: AssetCategory.LAPTOP, brand: "Dell", model: "Latitude 5440", purchaseCost: 82000, purchaseDaysAgo: 380, condition: AssetCondition.GOOD, status: AssetStatus.ASSIGNED, assignedEmail: "aditi.shah@pioneerworks.demo", locationNote: "Finance Office" },
  { code: "PPW-AST-004", name: "Dell Latitude Laptop #4", category: AssetCategory.LAPTOP, brand: "Dell", model: "Latitude 5440", purchaseCost: 82000, purchaseDaysAgo: 350, condition: AssetCondition.GOOD, status: AssetStatus.ASSIGNED, assignedEmail: "siddharth.kulkarni@pioneerworks.demo", locationNote: "Engineering Bay" },
  { code: "PPW-AST-005", name: "Dell Latitude Laptop #5", category: AssetCategory.LAPTOP, brand: "Dell", model: "Latitude 5440", purchaseCost: 82000, purchaseDaysAgo: 320, condition: AssetCondition.GOOD, status: AssetStatus.AVAILABLE, locationNote: "IT Store Room" },

  { code: "PPW-AST-006", name: "HP ProBook Laptop #1", category: AssetCategory.LAPTOP, brand: "HP", model: "ProBook 450 G10", purchaseCost: 74000, purchaseDaysAgo: 300, condition: AssetCondition.EXCELLENT, status: AssetStatus.ASSIGNED, assignedEmail: "payal.sharma@pioneerworks.demo", locationNote: "HR Office" },
  { code: "PPW-AST-007", name: "HP ProBook Laptop #2", category: AssetCategory.LAPTOP, brand: "HP", model: "ProBook 450 G10", purchaseCost: 74000, purchaseDaysAgo: 290, condition: AssetCondition.GOOD, status: AssetStatus.ASSIGNED, assignedEmail: "ritesh.shah@pioneerworks.demo", locationNote: "Engineering Bay" },
  { code: "PPW-AST-008", name: "HP ProBook Laptop #3", category: AssetCategory.LAPTOP, brand: "HP", model: "ProBook 450 G10", purchaseCost: 74000, purchaseDaysAgo: 280, condition: AssetCondition.DAMAGED, status: AssetStatus.UNDER_MAINTENANCE, locationNote: "IT Repair Bench" },

  { code: "PPW-AST-009", name: "Desktop Workstation #1", category: AssetCategory.DESKTOP, brand: "Lenovo", model: "ThinkStation P3", purchaseCost: 115000, purchaseDaysAgo: 450, condition: AssetCondition.GOOD, status: AssetStatus.ASSIGNED, assignedEmail: "isha.desai@pioneerworks.demo", locationNote: "Engineering Bay" },
  { code: "PPW-AST-010", name: "Desktop Workstation #2", category: AssetCategory.DESKTOP, brand: "Lenovo", model: "ThinkStation P3", purchaseCost: 115000, purchaseDaysAgo: 450, condition: AssetCondition.GOOD, status: AssetStatus.ASSIGNED, assignedEmail: "nisha.mehta@pioneerworks.demo", locationNote: "Finance Office" },

  { code: "PPW-AST-011", name: "Dell Monitor #1", category: AssetCategory.PERIPHERAL, brand: "Dell", model: "P2422H 24-inch", purchaseCost: 18500, purchaseDaysAgo: 360, condition: AssetCondition.EXCELLENT, status: AssetStatus.ASSIGNED, assignedEmail: "arjun.nair@pioneerworks.demo", locationNote: "Engineering Bay" },
  { code: "PPW-AST-012", name: "Dell Monitor #2", category: AssetCategory.PERIPHERAL, brand: "Dell", model: "P2422H 24-inch", purchaseCost: 18500, purchaseDaysAgo: 360, condition: AssetCondition.GOOD, status: AssetStatus.AVAILABLE, locationNote: "IT Store Room" },

  { code: "PPW-AST-013", name: "Keyboard and Mouse Set #1", category: AssetCategory.PERIPHERAL, brand: "Logitech", model: "MK270 Wireless", purchaseCost: 2400, purchaseDaysAgo: 240, condition: AssetCondition.GOOD, status: AssetStatus.ASSIGNED, assignedEmail: "harsh.vora@pioneerworks.demo", locationNote: "Finance Office" },
  { code: "PPW-AST-014", name: "Keyboard and Mouse Set #2", category: AssetCategory.PERIPHERAL, brand: "Logitech", model: "MK270 Wireless", purchaseCost: 2400, purchaseDaysAgo: 240, condition: AssetCondition.FAIR, status: AssetStatus.AVAILABLE, locationNote: "IT Store Room" },

  { code: "PPW-AST-015", name: "Barcode Scanner #1", category: AssetCategory.PERIPHERAL, brand: "Honeywell", model: "Voyager 1250g", purchaseCost: 9800, purchaseDaysAgo: 200, condition: AssetCondition.GOOD, status: AssetStatus.ASSIGNED, assignedEmail: "omkar.chavan@pioneerworks.demo", locationNote: "Dispatch Store" },

  // Production Equipment (8): Digital Vernier Caliper x2, Digital Micrometer x1, Industrial Drill Machine x2, Welding Machine x1, Torque Wrench x2
  { code: "PPW-AST-016", name: "Digital Vernier Caliper #1", category: AssetCategory.OTHER, brand: "Mitutoyo", model: "500-196-30", purchaseCost: 14500, purchaseDaysAgo: 500, condition: AssetCondition.GOOD, status: AssetStatus.ASSIGNED, assignedEmail: "rahul.deshmukh@pioneerworks.demo", locationNote: "Shop Floor Bay A" },
  { code: "PPW-AST-017", name: "Digital Vernier Caliper #2", category: AssetCategory.OTHER, brand: "Mitutoyo", model: "500-196-30", purchaseCost: 14500, purchaseDaysAgo: 500, condition: AssetCondition.GOOD, status: AssetStatus.ASSIGNED, assignedEmail: "suresh.pawar@pioneerworks.demo", locationNote: "Shop Floor Bay A" },

  { code: "PPW-AST-018", name: "Digital Micrometer #1", category: AssetCategory.OTHER, brand: "Mitutoyo", model: "293-240-30", purchaseCost: 22000, purchaseDaysAgo: 480, condition: AssetCondition.EXCELLENT, status: AssetStatus.ASSIGNED, assignedEmail: "aditya.more@pioneerworks.demo", locationNote: "QC Lab" },

  { code: "PPW-AST-019", name: "Industrial Drill Machine #1", category: AssetCategory.OTHER, brand: "Bosch", model: "GBM 1600 RE", purchaseCost: 19500, purchaseDaysAgo: 600, condition: AssetCondition.FAIR, status: AssetStatus.ASSIGNED, assignedEmail: "amit.patil@pioneerworks.demo", locationNote: "Shop Floor Bay B" },
  { code: "PPW-AST-020", name: "Industrial Drill Machine #2", category: AssetCategory.OTHER, brand: "Bosch", model: "GBM 1600 RE", purchaseCost: 19500, purchaseDaysAgo: 600, condition: AssetCondition.DAMAGED, status: AssetStatus.UNDER_MAINTENANCE, locationNote: "Maintenance Workshop" },

  { code: "PPW-AST-021", name: "Welding Machine #1", category: AssetCategory.OTHER, brand: "ESAB", model: "Buddy Arc 200", purchaseCost: 34000, purchaseDaysAgo: 550, condition: AssetCondition.GOOD, status: AssetStatus.ASSIGNED, assignedEmail: "akash.joshi@pioneerworks.demo", locationNote: "Fabrication Bay" },

  { code: "PPW-AST-022", name: "Torque Wrench #1", category: AssetCategory.OTHER, brand: "Gedore", model: "Torcofix K 20-200", purchaseCost: 16200, purchaseDaysAgo: 420, condition: AssetCondition.GOOD, status: AssetStatus.ASSIGNED, assignedEmail: "tejas.shinde@pioneerworks.demo", locationNote: "Assembly Line 2" },
  { code: "PPW-AST-023", name: "Torque Wrench #2", category: AssetCategory.OTHER, brand: "Gedore", model: "Torcofix K 20-200", purchaseCost: 16200, purchaseDaysAgo: 420, condition: AssetCondition.GOOD, status: AssetStatus.AVAILABLE, locationNote: "Tool Crib" },

  // Office Equipment (5): Office Printer x1, Projector x1, Office Chair x2, UPS x1
  { code: "PPW-AST-024", name: "Office Printer #1", category: AssetCategory.PERIPHERAL, brand: "HP", model: "LaserJet Pro M404dn", purchaseCost: 28000, purchaseDaysAgo: 700, condition: AssetCondition.GOOD, status: AssetStatus.AVAILABLE, locationNote: "Admin Common Area" },
  { code: "PPW-AST-025", name: "Projector #1", category: AssetCategory.OTHER, brand: "Epson", model: "EB-E01 XGA", purchaseCost: 42000, purchaseDaysAgo: 800, condition: AssetCondition.POOR, status: AssetStatus.RETIRED, locationNote: "Conference Room B" },
  { code: "PPW-AST-026", name: "Office Chair #1", category: AssetCategory.FURNITURE, brand: "Featherlite", model: "Helix High Back", purchaseCost: 12500, purchaseDaysAgo: 300, condition: AssetCondition.EXCELLENT, status: AssetStatus.ASSIGNED, assignedEmail: "kavita.rao@pioneerworks.demo", locationNote: "HR Office" },
  { code: "PPW-AST-027", name: "Office Chair #2", category: AssetCategory.FURNITURE, brand: "Featherlite", model: "Helix High Back", purchaseCost: 12500, purchaseDaysAgo: 300, condition: AssetCondition.GOOD, status: AssetStatus.AVAILABLE, locationNote: "Admin Store" },
  { code: "PPW-AST-028", name: "UPS #1", category: AssetCategory.OTHER, brand: "APC", model: "Back-UPS Pro 1500VA", purchaseCost: 19000, purchaseDaysAgo: 900, condition: AssetCondition.DAMAGED, status: AssetStatus.DISPOSED, locationNote: "E-Waste Quarantine" },

  // Safety Equipment (2): Safety Helmet Set x1, Industrial Safety Kit x1
  { code: "PPW-AST-029", name: "Safety Helmet Set #1", category: AssetCategory.OTHER, brand: "3M", model: "H-700 Series Pack", purchaseCost: 7500, purchaseDaysAgo: 180, condition: AssetCondition.EXCELLENT, status: AssetStatus.ASSIGNED, assignedEmail: "vikram.jadhav@pioneerworks.demo", locationNote: "Shop Floor Night Shift" },
  { code: "PPW-AST-030", name: "Industrial Safety Kit #1", category: AssetCategory.OTHER, brand: "Karam", model: "PN-560 Full Kit", purchaseCost: 11200, purchaseDaysAgo: 180, condition: AssetCondition.GOOD, status: AssetStatus.ASSIGNED, assignedEmail: "prasad.kulkarni@pioneerworks.demo", locationNote: "Maintenance Bay" },
];

// ── 20 Realistic Tasks Across All Departments ───────────────────────────────
export interface SeedTaskSpec {
  code: string;
  title: string;
  description: string;
  department: "Operations" | "Engineering" | "Finance" | "Human Resources";
  assignedEmail: string;
  createdByEmail: string;
  reviewerEmail?: string;
  priority: TaskPriority;
  status: TaskStatus;
  progress: number;
  dueDaysOffset: number; // negative = overdue
  comment?: string;
  reviewFeedback?: string;
}

export const TASK_LIST: SeedTaskSpec[] = [
  // Operations (6)
  {
    code: "TSK-2026-0001",
    title: "Complete production batch inspection.",
    description: "Inspect dimensional tolerances on CNC batch #42 shaft assemblies.",
    department: "Operations",
    assignedEmail: "rahul.deshmukh@pioneerworks.demo",
    createdByEmail: "sneha.kulkarni@pioneerworks.demo",
    reviewerEmail: "amit.patil@pioneerworks.demo",
    priority: TaskPriority.HIGH,
    status: TaskStatus.IN_PROGRESS,
    progress: 65,
    dueDaysOffset: 2,
    comment: "First 30 units passed micrometer check; remaining 20 in progress.",
  },
  {
    code: "TSK-2026-0002",
    title: "Verify raw material inventory.",
    description: "Reconcile SS304 bar stock and fasteners against bin cards.",
    department: "Operations",
    assignedEmail: "omkar.chavan@pioneerworks.demo",
    createdByEmail: "sneha.kulkarni@pioneerworks.demo",
    reviewerEmail: "amit.patil@pioneerworks.demo",
    priority: TaskPriority.MEDIUM,
    status: TaskStatus.UNDER_REVIEW,
    progress: 100,
    dueDaysOffset: 1,
    comment: "Physical count complete; awaiting supervisor sign-off.",
  },
  {
    code: "TSK-2026-0003",
    title: "Update daily production report.",
    description: "Log shift output, scrap rate, and machine downtime metrics.",
    department: "Operations",
    assignedEmail: "suresh.pawar@pioneerworks.demo",
    createdByEmail: "amit.patil@pioneerworks.demo",
    reviewerEmail: "amit.patil@pioneerworks.demo",
    priority: TaskPriority.HIGH,
    status: TaskStatus.COMPLETED,
    progress: 100,
    dueDaysOffset: -1,
    reviewFeedback: "Verified and archived for weekly review.",
  },
  {
    code: "TSK-2026-0004",
    title: "Inspect machine operating conditions.",
    description: "Check coolant levels, spindle vibration, and hydraulic pressure.",
    department: "Operations",
    assignedEmail: "akash.joshi@pioneerworks.demo",
    createdByEmail: "sneha.kulkarni@pioneerworks.demo",
    priority: TaskPriority.URGENT,
    status: TaskStatus.IN_PROGRESS,
    progress: 40,
    dueDaysOffset: -2, // Overdue
    comment: "Delayed due to spare seal delivery; replacement in progress.",
  },
  {
    code: "TSK-2026-0005",
    title: "Complete packaging quality checklist.",
    description: "Verify anti-rust wrapping and pallet labeling for export batch.",
    department: "Operations",
    assignedEmail: "aditya.more@pioneerworks.demo",
    createdByEmail: "sneha.kulkarni@pioneerworks.demo",
    priority: TaskPriority.MEDIUM,
    status: TaskStatus.ON_HOLD, // Blocked
    progress: 20,
    dueDaysOffset: 3,
    comment: "Blocked: awaiting updated export barcode labels from dispatch.",
  },
  {
    code: "TSK-2026-0006",
    title: "Verify finished goods dispatch.",
    description: "Cross-check packing slip quantities before carrier pickup.",
    department: "Operations",
    assignedEmail: "aniket.deshmukh@pioneerworks.demo",
    createdByEmail: "sneha.kulkarni@pioneerworks.demo",
    priority: TaskPriority.HIGH,
    status: TaskStatus.TO_DO,
    progress: 0,
    dueDaysOffset: 4,
  },

  // Engineering (5)
  {
    code: "TSK-2026-0007",
    title: "Resolve workstation connectivity issue.",
    description: "Diagnose intermittent LAN drops on Shop Floor Bay A terminals.",
    department: "Engineering",
    assignedEmail: "siddharth.kulkarni@pioneerworks.demo",
    createdByEmail: "ananya.mehta@pioneerworks.demo",
    reviewerEmail: "ananya.mehta@pioneerworks.demo",
    priority: TaskPriority.URGENT,
    status: TaskStatus.COMPLETED,
    progress: 100,
    dueDaysOffset: -1,
    reviewFeedback: "Switch port replaced and ping stability verified.",
  },
  {
    code: "TSK-2026-0008",
    title: "Complete equipment software update.",
    description: "Deploy firmware v4.2 patch to CNC telemetry gateways.",
    department: "Engineering",
    assignedEmail: "ritesh.shah@pioneerworks.demo",
    createdByEmail: "ananya.mehta@pioneerworks.demo",
    reviewerEmail: "ananya.mehta@pioneerworks.demo",
    priority: TaskPriority.HIGH,
    status: TaskStatus.UNDER_REVIEW,
    progress: 100,
    dueDaysOffset: 1,
    comment: "All 6 gateways patched; validation logs attached.",
  },
  {
    code: "TSK-2026-0009",
    title: "Investigate system performance issue.",
    description: "Profile ERMS attendance export query latency during peak hours.",
    department: "Engineering",
    assignedEmail: "isha.desai@pioneerworks.demo",
    createdByEmail: "ananya.mehta@pioneerworks.demo",
    priority: TaskPriority.HIGH,
    status: TaskStatus.IN_PROGRESS,
    progress: 55,
    dueDaysOffset: -1, // Overdue
    comment: "Identified missing index on attendanceDate filter; testing fix.",
  },
  {
    code: "TSK-2026-0010",
    title: "Review engineering documentation.",
    description: "Update SOPs for automated sensor calibration pipeline.",
    department: "Engineering",
    assignedEmail: "meera.kulkarni@pioneerworks.demo",
    createdByEmail: "ananya.mehta@pioneerworks.demo",
    priority: TaskPriority.LOW,
    status: TaskStatus.TO_DO,
    progress: 0,
    dueDaysOffset: 6,
  },
  {
    code: "TSK-2026-0011",
    title: "Perform preventive equipment inspection.",
    description: "Run diagnostic check on UPS battery health and server rack fans.",
    department: "Engineering",
    assignedEmail: "dev.malhotra@pioneerworks.demo",
    createdByEmail: "ananya.mehta@pioneerworks.demo",
    priority: TaskPriority.MEDIUM,
    status: TaskStatus.ON_HOLD, // Blocked
    progress: 30,
    dueDaysOffset: 2,
    comment: "Blocked: scheduled maintenance window pending weekend approval.",
  },

  // Finance (3)
  {
    code: "TSK-2026-0012",
    title: "Verify supplier invoices.",
    description: "Match raw material vendor invoices against GRN receipts.",
    department: "Finance",
    assignedEmail: "nisha.mehta@pioneerworks.demo",
    createdByEmail: "aditi.shah@pioneerworks.demo",
    reviewerEmail: "aditi.shah@pioneerworks.demo",
    priority: TaskPriority.HIGH,
    status: TaskStatus.UNDER_REVIEW,
    progress: 100,
    dueDaysOffset: 1,
    comment: "All 14 vendor invoices verified against POs.",
  },
  {
    code: "TSK-2026-0013",
    title: "Prepare monthly expense report.",
    description: "Consolidate travel, utility, and maintenance petty cash vouchers.",
    department: "Finance",
    assignedEmail: "harsh.vora@pioneerworks.demo",
    createdByEmail: "aditi.shah@pioneerworks.demo",
    priority: TaskPriority.MEDIUM,
    status: TaskStatus.IN_PROGRESS,
    progress: 70,
    dueDaysOffset: 3,
  },
  {
    code: "TSK-2026-0014",
    title: "Reconcile purchase records.",
    description: "Reconcile Q4 tooling purchase ledger with bank statements.",
    department: "Finance",
    assignedEmail: "snehal.patil@pioneerworks.demo",
    createdByEmail: "aditi.shah@pioneerworks.demo",
    reviewerEmail: "aditi.shah@pioneerworks.demo",
    priority: TaskPriority.MEDIUM,
    status: TaskStatus.COMPLETED,
    progress: 100,
    dueDaysOffset: -3,
    reviewFeedback: "Zero variance confirmed.",
  },

  // Human Resources (4)
  {
    code: "TSK-2026-0015",
    title: "Complete employee onboarding.",
    description: "Finalize ID cards, induction checklist, and policy acknowledgement.",
    department: "Human Resources",
    assignedEmail: "rohan.desai@pioneerworks.demo",
    createdByEmail: "payal.sharma@pioneerworks.demo",
    reviewerEmail: "neha.kulkarni@pioneerworks.demo",
    priority: TaskPriority.HIGH,
    status: TaskStatus.IN_PROGRESS,
    progress: 80,
    dueDaysOffset: 2,
  },
  {
    code: "TSK-2026-0016",
    title: "Verify employee attendance records.",
    description: "Audit biometric logs and approved correction requests before payroll.",
    department: "Human Resources",
    assignedEmail: "kavita.rao@pioneerworks.demo",
    createdByEmail: "payal.sharma@pioneerworks.demo",
    reviewerEmail: "neha.kulkarni@pioneerworks.demo",
    priority: TaskPriority.URGENT,
    status: TaskStatus.UNDER_REVIEW,
    progress: 100,
    dueDaysOffset: 1,
  },
  {
    code: "TSK-2026-0017",
    title: "Prepare monthly leave summary.",
    description: "Compile approved, pending, and unpaid leave totals by department.",
    department: "Human Resources",
    assignedEmail: "pooja.nair@pioneerworks.demo",
    createdByEmail: "neha.kulkarni@pioneerworks.demo",
    priority: TaskPriority.MEDIUM,
    status: TaskStatus.COMPLETED,
    progress: 100,
    dueDaysOffset: -2,
    reviewFeedback: "Shared with Finance for payroll input.",
  },
  {
    code: "TSK-2026-0018",
    title: "Update employee documentation.",
    description: "Verify KYC and emergency contact updates for Operations staff.",
    department: "Human Resources",
    assignedEmail: "rohan.desai@pioneerworks.demo",
    createdByEmail: "payal.sharma@pioneerworks.demo",
    priority: TaskPriority.LOW,
    status: TaskStatus.TO_DO,
    progress: 0,
    dueDaysOffset: -1, // Overdue
  },

  // Cross-department (2)
  {
    code: "TSK-2026-0019",
    title: "Complete safety compliance review.",
    description: "Quarterly PPE, fire extinguisher, and emergency exit audit.",
    department: "Operations",
    assignedEmail: "amit.patil@pioneerworks.demo",
    createdByEmail: "jayesh.chaudhari@pioneerworks.demo",
    reviewerEmail: "sneha.kulkarni@pioneerworks.demo",
    priority: TaskPriority.HIGH,
    status: TaskStatus.IN_PROGRESS,
    progress: 60,
    dueDaysOffset: 5,
  },
  {
    code: "TSK-2026-0020",
    title: "Prepare weekly operations report.",
    description: "Summarize throughput, attendance, and open maintenance tickets.",
    department: "Operations",
    assignedEmail: "sneha.kulkarni@pioneerworks.demo",
    createdByEmail: "jayesh.chaudhari@pioneerworks.demo",
    reviewerEmail: "jayesh.chaudhari@pioneerworks.demo",
    priority: TaskPriority.HIGH,
    status: TaskStatus.COMPLETED,
    progress: 100,
    dueDaysOffset: -1,
    reviewFeedback: "Reviewed in Monday leadership standup.",
  },
];

// ---------------------------------------------------------------------------
// 2. SEED EXECUTION
// ---------------------------------------------------------------------------

async function syncRbacTables() {
  console.log("0️⃣  Syncing normalized Role, Permission & RolePermission tables...");
  const roleMap = new Map<UserRole, string>();
  for (const roleCode of Object.values(UserRole)) {
    const meta = ROLE_METADATA[roleCode];
    const role = await prisma.role.upsert({
      where: { code: roleCode },
      update: { name: meta.name, description: meta.description, scope: meta.scope, isSystem: true },
      create: { code: roleCode, name: meta.name, description: meta.description, scope: meta.scope, isSystem: true },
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
      create: { code: permCode, module: moduleName, action: actionName, description: `Permission ${permCode}` },
    });
    permMap.set(permCode, perm.id);
  }

  for (const [roleCode, perms] of Object.entries(ROLE_PERMISSIONS) as Array<[UserRole, Permission[]]>) {
    const roleId = roleMap.get(roleCode);
    if (!roleId) continue;
    const scope = getRoleScope(roleCode);
    for (const permCode of perms) {
      const permissionId = permMap.get(permCode);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId, permissionId } },
        update: { scope },
        create: { roleId, permissionId, scope },
      });
    }
  }
  return roleMap;
}

export async function runPioneerSeed() {
  console.log(`\n🌱 Starting Idempotent Seed for ${COMPANY_NAME}...`);
  const now = new Date();
  const todayStr = formatDateYMD(now);
  const yesterday = addDays(now, -1);
  const yesterdayStr = formatDateYMD(yesterday);

  const roleMap = await syncRbacTables();

  // ── 1. Company (Preserve existing if present) ──────────────────────────────
  let company = await prisma.company.findFirst({ where: { name: COMPANY_NAME } });
  if (!company) {
    company = await prisma.company.create({
      data: {
        name: COMPANY_NAME,
        email: "contact@pioneerworks.demo",
        city: "Pune",
        state: "Maharashtra",
        country: "India",
        timezone: "Asia/Kolkata",
        workingDays: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"],
        policies: {
          leaveRequiresHrFinalApproval: true,
          allowSupervisorAssetHandover: true,
          payrollReviewerRole: "OWNER",
        },
      },
    });
    console.log(`   + Created company: ${company.name} (${company.id})`);
  } else {
    console.log(`   = Reusing existing company: ${company.name} (${company.id})`);
  }
  const companyId = company.id;

  // ── 2. Departments (Preserve 4 existing) ──────────────────────────────────
  const deptNames = ["Operations", "Engineering", "Finance", "Human Resources"] as const;
  const deptMap = new Map<string, string>();
  for (const name of deptNames) {
    const dept = await prisma.department.upsert({
      where: { companyId_name: { companyId, name } },
      update: {},
      create: { companyId, name, status: "ACTIVE" },
    });
    deptMap.set(name, dept.id);
  }
  console.log(`   ✓ Departments ready (${deptMap.size}): ${deptNames.join(", ")}`);

  // ── 3. Designations (Preserve existing 4, add missing) ────────────────────
  const requiredDesignations = Array.from(new Set(EMPLOYEE_ROSTER.map((e) => e.designation)));
  const desigMap = new Map<string, string>();
  for (const name of requiredDesignations) {
    const desig = await prisma.designation.upsert({
      where: { companyId_name: { companyId, name } },
      update: {},
      create: { companyId, name, status: "ACTIVE" },
    });
    desigMap.set(name, desig.id);
  }
  console.log(`   ✓ Designations ready (${desigMap.size})`);

  // ── 4. Users (5 Login Accounts) & Employees (45 Profiles, preserving existing) ──
  const empByEmail = new Map<string, { id: string; userId: string | null; departmentId: string | null }>();
  const userByEmail = new Map<string, string>();

  let createdUsers = 0;
  let reusedUsers = 0;
  let createdEmployees = 0;
  let reusedEmployees = 0;

  for (const spec of EMPLOYEE_ROSTER) {
    const deptId = deptMap.get(spec.department)!;
    const desigId = desigMap.get(spec.designation)!;
    const roleId = roleMap.get(spec.role) ?? null;
    const shouldHaveLogin = PRIMARY_LOGIN_EMAILS.has(spec.email);

    let resolvedUserId: string | null = null;
    if (shouldHaveLogin) {
      // Check existing User by email (never modify password or existing user)
      let user = await prisma.user.findUnique({ where: { email: spec.email } });
      if (!user) {
        const pwHash = await hashPassword(getDemoPassword(spec.passwordEnvKey || "DEMO_SEED_PASSWORD"));
        user = await prisma.user.create({
          data: {
            name: spec.name,
            email: spec.email,
            passwordHash: pwHash,
            role: spec.role,
            roleId,
            status: "ACTIVE",
            companyId,
          },
        });
        createdUsers++;
      } else {
        reusedUsers++;
      }
      resolvedUserId = user.id;
      userByEmail.set(spec.email, user.id);
    }

    // Check existing Employee by email OR employeeCode (preserve existing untouched)
    let emp = await prisma.employee.findFirst({
      where: {
        companyId,
        OR: [{ email: spec.email }, { employeeCode: spec.code }],
      },
    });
    if (!emp) {
      emp = await prisma.employee.create({
        data: {
          companyId,
          employeeCode: spec.code,
          name: spec.name,
          email: spec.email,
          phone: spec.phone,
          role: spec.role,
          status: "ACTIVE",
          userId: resolvedUserId,
          departmentId: deptId,
          designationId: desigId,
          joiningDate: addDays(now, -spec.joiningDaysAgo),
        },
      });
      createdEmployees++;
    } else {
      reusedEmployees++;
    }

    empByEmail.set(spec.email, {
      id: emp.id,
      userId: emp.userId,
      departmentId: emp.departmentId ?? deptId,
    });

    // Ensure DepartmentMembership exists (idempotent)
    if (emp.departmentId) {
      await prisma.departmentMembership.upsert({
        where: {
          departmentId_employeeId: {
            departmentId: emp.departmentId,
            employeeId: emp.id,
          },
        },
        update: {},
        create: {
          companyId,
          departmentId: emp.departmentId,
          employeeId: emp.id,
          role: spec.role === UserRole.DEPARTMENT_MANAGER ? "MANAGER" : "MEMBER",
          isPrimary: true,
        },
      });
    }
  }

  // Link Department Managers (only if managerId is currently null)
  const deptManagerMap: Array<{ dept: string; email: string }> = [
    { dept: "Operations", email: "sneha.kulkarni@pioneerworks.demo" },
    { dept: "Engineering", email: "ananya.mehta@pioneerworks.demo" },
    { dept: "Finance", email: "aditi.shah@pioneerworks.demo" },
    { dept: "Human Resources", email: "neha.kulkarni@pioneerworks.demo" },
  ];
  for (const dm of deptManagerMap) {
    const deptId = deptMap.get(dm.dept)!;
    const mgr = empByEmail.get(dm.email);
    if (mgr) {
      await prisma.department.updateMany({
        where: { id: deptId, managerId: null },
        data: { managerId: mgr.id },
      });
    }
  }

  // Link Supervisors (only if supervisorId is currently null, skip preserveExistingOnly if desired except Aarav)
  for (const spec of EMPLOYEE_ROSTER) {
    if (!spec.supervisorEmail) continue;
    const emp = empByEmail.get(spec.email);
    const sup = empByEmail.get(spec.supervisorEmail);
    if (emp && sup) {
      await prisma.employee.updateMany({
        where: { id: emp.id, supervisorId: null },
        data: { supervisorId: sup.id },
      });
    }
  }
  console.log(
    `   ✓ Users: ${createdUsers} created, ${reusedUsers} reused | Employees: ${createdEmployees} created, ${reusedEmployees} reused`
  );

  // ── 5. Shifts & Assignments (2 Shifts) ────────────────────────────────────
  const dayShift = await prisma.shift.upsert({
    where: { companyId_code: { companyId, code: "PPW-DAY" } },
    update: {},
    create: {
      companyId,
      name: "General / Day Shift",
      code: "PPW-DAY",
      startTime: "09:00",
      endTime: "18:00",
      breakDurationMinutes: 60,
      gracePeriodMinutes: 10,
      workingDays: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"],
      isOvernight: false,
      status: "ACTIVE",
    },
  });

  const nightShift = await prisma.shift.upsert({
    where: { companyId_code: { companyId, code: "PPW-NIGHT" } },
    update: {},
    create: {
      companyId,
      name: "Night Shift",
      code: "PPW-NIGHT",
      startTime: "22:00",
      endTime: "06:00",
      breakDurationMinutes: 60,
      gracePeriodMinutes: 10,
      workingDays: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"],
      isOvernight: true,
      status: "ACTIVE",
    },
  });

  const ownerUserId = userByEmail.get("jayesh.chaudhari@pioneerworks.demo")!;
  const payalUserId = userByEmail.get("payal.sharma@pioneerworks.demo")!;

  const shiftAssignmentByEmpId = new Map<string, { shiftId: string; assignmentId: string }>();
  for (const spec of EMPLOYEE_ROSTER) {
    const emp = empByEmail.get(spec.email)!;
    const targetShift = spec.shift === "NIGHT" ? nightShift : dayShift;
    let sa = await prisma.shiftAssignment.findFirst({
      where: { companyId, employeeId: emp.id },
    });
    if (!sa) {
      sa = await prisma.shiftAssignment.create({
        data: {
          companyId,
          employeeId: emp.id,
          shiftId: targetShift.id,
          effectiveFrom: addDays(now, -180),
          assignedById: ownerUserId,
        },
      });
    }
    shiftAssignmentByEmpId.set(emp.id, { shiftId: sa.shiftId, assignmentId: sa.id });
  }
  console.log(`   ✓ Shifts ready (2): General / Day Shift, Night Shift`);

  // ── 6. Leave Types, Balances & Requests ───────────────────────────────────
  const leaveTypeSpecs = [
    { name: "Casual Leave", code: "CL", paid: true, maxDays: 12, notice: 1 },
    { name: "Sick Leave", code: "SL", paid: true, maxDays: 10, notice: 0 },
    { name: "Earned Leave", code: "EL", paid: true, maxDays: 15, notice: 3 },
    { name: "Unpaid Leave", code: "UL", paid: false, maxDays: 30, notice: 1 },
  ];
  const ltMap = new Map<string, { id: string; maxDays: number }>();
  for (const lt of leaveTypeSpecs) {
    const record = await prisma.leaveType.upsert({
      where: { companyId_code: { companyId, code: lt.code } },
      update: {},
      create: {
        companyId,
        name: lt.name,
        code: lt.code,
        paid: lt.paid,
        maximumDays: lt.maxDays,
        requiresApproval: true,
        allowHalfDay: true,
        minimumNoticeDays: lt.notice,
        status: "ACTIVE",
      },
    });
    ltMap.set(lt.code, { id: record.id, maxDays: lt.maxDays });
  }

  const periodStart = new Date(`${now.getFullYear()}-01-01T00:00:00.000Z`);
  const periodEnd = new Date(`${now.getFullYear()}-12-31T23:59:59.000Z`);

  await prisma.leaveBalance.createMany({
    data: EMPLOYEE_ROSTER.flatMap((spec) => {
      const empId = empByEmail.get(spec.email)!.id;
      return leaveTypeSpecs.map((lt) => ({
        companyId,
        employeeId: empId,
        leaveTypeId: ltMap.get(lt.code)!.id,
        periodStart,
        periodEnd,
        allocatedDays: lt.maxDays,
        usedDays: 0,
        pendingDays: 0,
      }));
    }),
    skipDuplicates: true,
  });

  // Seed Leave Requests only if company has 0 leaveRequests (idempotent)
  const existingLeaveCount = await prisma.leaveRequest.count({ where: { companyId } });
  if (existingLeaveCount === 0) {
    const dPlus2 = formatDateYMD(addDays(now, 2));
    const dPlus3 = formatDateYMD(addDays(now, 3));
    const dPlus5 = formatDateYMD(addDays(now, 5));
    const dPlus7 = formatDateYMD(addDays(now, 7));
    const dPlus10 = formatDateYMD(addDays(now, 10));
    const dMinus5 = formatDateYMD(addDays(now, -5));
    const dMinus4 = formatDateYMD(addDays(now, -4));

    const leaveSeeds = [
      // 5 Pending
      { email: "rahul.deshmukh@pioneerworks.demo", code: "CL", start: dPlus2, end: dPlus3, days: 2, reason: "Family function", status: "PENDING_SUPERVISOR" as const, stage: "SUPERVISOR" },
      { email: "suresh.pawar@pioneerworks.demo", code: "SL", start: dPlus2, end: dPlus2, days: 1, reason: "Medical appointment", status: "PENDING_MANAGER" as const, stage: "MANAGER" },
      { email: "isha.desai@pioneerworks.demo", code: "EL", start: dPlus5, end: dPlus7, days: 3, reason: "Planned vacation", status: "PENDING_MANAGER" as const, stage: "MANAGER" },
      { email: "harsh.vora@pioneerworks.demo", code: "CL", start: dPlus3, end: dPlus3, days: 1, reason: "Personal work", status: "PENDING_HR" as const, stage: "HR", recommend: "RECOMMEND_APPROVE" },
      { email: "rohan.desai@pioneerworks.demo", code: "SL", start: dPlus7, end: addDays(now, 8) ? formatDateYMD(addDays(now, 8)) : dPlus7, days: 2, reason: "Health-related leave", status: "PENDING_HR" as const, stage: "HR", recommend: "RECOMMEND_APPROVE" },
      // 2 Rejected
      { email: "kunal.shinde@pioneerworks.demo", code: "CL", start: dMinus5, end: dMinus4, days: 2, reason: "Personal work", status: "REJECTED" as const, stage: "COMPLETED", rejectReason: "Peak production batch schedule — please reschedule" },
      { email: "arjun.nair@pioneerworks.demo", code: "EL", start: dPlus10, end: formatDateYMD(addDays(now, 13)), days: 4, reason: "Planned vacation", status: "REJECTED" as const, stage: "COMPLETED", rejectReason: "Critical sprint release week" },
      // 3 Approved (matching the 3 ON_LEAVE employees today)
      { email: "manish.yadav@pioneerworks.demo", code: "SL", start: todayStr, end: todayStr, days: 1, reason: "Health-related leave", status: "APPROVED" as const, stage: "COMPLETED" },
      { email: "varun.joshi@pioneerworks.demo", code: "CL", start: todayStr, end: todayStr, days: 1, reason: "Medical appointment", status: "APPROVED" as const, stage: "COMPLETED" },
      { email: "nisha.mehta@pioneerworks.demo", code: "UL", start: todayStr, end: todayStr, days: 1, reason: "Personal work", status: "APPROVED" as const, stage: "COMPLETED" },
    ];

    for (const lr of leaveSeeds) {
      const emp = empByEmail.get(lr.email)!;
      const ltId = ltMap.get(lr.code)!.id;
      const created = await prisma.leaveRequest.create({
        data: {
          companyId,
          employeeId: emp.id,
          leaveTypeId: ltId,
          startDate: lr.start,
          endDate: lr.end,
          days: lr.days,
          reason: lr.reason,
          status: lr.status,
          currentStage: lr.stage,
          managerRecommendation: lr.recommend ?? null,
          rejectionReason: lr.rejectReason ?? null,
        },
      });

      await prisma.leaveApprovalHistory.create({
        data: {
          companyId,
          leaveRequestId: created.id,
          action: lr.status === "APPROVED" ? "HR_APPROVED" : lr.status === "REJECTED" ? "REJECTED" : "SUBMITTED",
          previousStatus: lr.status.startsWith("PENDING") ? null : "PENDING_HR",
          newStatus: lr.status,
          actorId: lr.status === "APPROVED" || lr.status === "REJECTED" ? payalUserId : (emp.userId || payalUserId),
          actorRole: lr.status === "APPROVED" || lr.status === "REJECTED" ? "HR_ADMIN" : (emp.userId ? "EMPLOYEE" : "HR_ADMIN"),
          comments: lr.rejectReason || lr.reason,
        },
      });

      if (lr.status.startsWith("PENDING")) {
        await prisma.leaveBalance.updateMany({
          where: { companyId, employeeId: emp.id, leaveTypeId: ltId, periodStart },
          data: { pendingDays: { increment: lr.days } },
        });
      } else if (lr.status === "APPROVED") {
        await prisma.leaveBalance.updateMany({
          where: { companyId, employeeId: emp.id, leaveTypeId: ltId, periodStart },
          data: { usedDays: { increment: lr.days } },
        });
      }
    }
    console.log(`   ✓ Leave Requests seeded: 5 pending, 2 rejected, 3 approved`);
  } else {
    console.log(`   = Reusing existing Leave Requests (${existingLeaveCount})`);
  }

  // ── 7. Attendance (39 Present, 6 Absent/On-Leave for todayStr) ────────────
  const onLeaveEmails = new Set([
    "manish.yadav@pioneerworks.demo",
    "varun.joshi@pioneerworks.demo",
    "nisha.mehta@pioneerworks.demo",
  ]);
  const absentEmails = new Set([
    "ganesh.patil@pioneerworks.demo",
    "tanvi.gokhale@pioneerworks.demo",
    "kalyani.joshi@pioneerworks.demo",
  ]);
  const lateEmails = new Set([
    "rahul.deshmukh@pioneerworks.demo",
    "rohit.gaikwad@pioneerworks.demo",
  ]);
  const halfDayEmail = "prasad.kulkarni@pioneerworks.demo";
  const missingClockOutEmail = "nikhil.patil@pioneerworks.demo";
  const overtimeEmail = "siddharth.kulkarni@pioneerworks.demo";

  let attendanceSeeded = 0;
  for (const spec of EMPLOYEE_ROSTER) {
    const emp = empByEmail.get(spec.email)!;
    const sa = shiftAssignmentByEmpId.get(emp.id)!;

    const existingToday = await prisma.attendance.findUnique({
      where: { companyId_employeeId_attendanceDate: { companyId, employeeId: emp.id, attendanceDate: todayStr } },
    });
    if (!existingToday) {
      let status: "PRESENT" | "LATE" | "HALF_DAY" | "ABSENT" | "ON_LEAVE" | "NOT_CLOCKED_OUT" = "PRESENT";
      let clockIn: Date | null = null;
      let clockOut: Date | null = null;
      let lateMinutes = 0;
      let workedMinutes = 0;
      let breakMinutes = 0;
      let overtimeMinutes = 0;

      if (onLeaveEmails.has(spec.email)) {
        status = "ON_LEAVE";
      } else if (absentEmails.has(spec.email)) {
        status = "ABSENT";
      } else if (spec.shift === "NIGHT") {
        // Overnight shift: yesterday 22:00 -> today 06:00
        clockIn = atLocalTime(yesterday, 22, 0);
        clockOut = atLocalTime(now, 6, 0);
        breakMinutes = 60;
        workedMinutes = 420;
      } else if (lateEmails.has(spec.email)) {
        status = "LATE";
        clockIn = atLocalTime(now, 9, 25);
        clockOut = atLocalTime(now, 18, 0);
        lateMinutes = 25;
        breakMinutes = 60;
        workedMinutes = 455;
      } else if (spec.email === halfDayEmail) {
        status = "HALF_DAY";
        clockIn = atLocalTime(now, 9, 0);
        clockOut = atLocalTime(now, 13, 30);
        breakMinutes = 30;
        workedMinutes = 240;
      } else if (spec.email === missingClockOutEmail) {
        status = "NOT_CLOCKED_OUT";
        clockIn = atLocalTime(now, 9, 5);
        clockOut = null;
      } else if (spec.email === overtimeEmail) {
        status = "PRESENT";
        clockIn = atLocalTime(now, 9, 0);
        clockOut = atLocalTime(now, 19, 30);
        breakMinutes = 60;
        workedMinutes = 570;
        overtimeMinutes = 90;
      } else {
        clockIn = atLocalTime(now, 9, 0);
        clockOut = atLocalTime(now, 18, 0);
        breakMinutes = 60;
        workedMinutes = 480;
      }

      await prisma.attendance.create({
        data: {
          companyId,
          employeeId: emp.id,
          shiftId: sa.shiftId,
          shiftAssignmentId: sa.assignmentId,
          attendanceDate: todayStr,
          clockIn,
          clockOut,
          status,
          lateMinutes,
          workedMinutes,
          breakMinutes,
          overtimeMinutes,
        },
      });
      attendanceSeeded++;
    }
  }

  // Yesterday's attendance + 1 Approved Attendance Correction for Rahul Deshmukh
  const rahul = empByEmail.get("rahul.deshmukh@pioneerworks.demo")!;
  const rahulSa = shiftAssignmentByEmpId.get(rahul.id)!;
  let rahulYesterday = await prisma.attendance.findUnique({
    where: { companyId_employeeId_attendanceDate: { companyId, employeeId: rahul.id, attendanceDate: yesterdayStr } },
  });
  if (!rahulYesterday) {
    rahulYesterday = await prisma.attendance.create({
      data: {
        companyId,
        employeeId: rahul.id,
        shiftId: rahulSa.shiftId,
        shiftAssignmentId: rahulSa.assignmentId,
        attendanceDate: yesterdayStr,
        clockIn: atLocalTime(yesterday, 9, 0),
        clockOut: atLocalTime(yesterday, 18, 0),
        status: "PRESENT",
        workedMinutes: 480,
        breakMinutes: 60,
      },
    });
  }
  const existingCorrection = await prisma.attendanceCorrection.findFirst({
    where: { companyId, attendanceId: rahulYesterday.id },
  });
  if (!existingCorrection && rahul.userId) {
    await prisma.attendanceCorrection.create({
      data: {
        companyId,
        attendanceId: rahulYesterday.id,
        requestedById: rahul.userId,
        approvedById: payalUserId,
        previousClockIn: atLocalTime(yesterday, 9, 45),
        previousClockOut: atLocalTime(yesterday, 18, 0),
        correctedClockIn: atLocalTime(yesterday, 9, 0),
        correctedClockOut: atLocalTime(yesterday, 18, 0),
        reason: "Biometric terminal sync delay at main gate",
        status: "APPROVED",
        reviewedAt: now,
      },
    });
  }
  console.log(`   ✓ Attendance seeded for ${todayStr} (${attendanceSeeded} new) + 1 approved correction`);

  // ── 8. Assets (Exactly 30 Assets + Allocation/Return History + Maintenance) ─
  let createdAssets = 0;
  for (const a of ASSET_CATALOG) {
    const assignedEmpId = a.assignedEmail ? empByEmail.get(a.assignedEmail)?.id ?? null : null;
    const existing = await prisma.asset.findUnique({
      where: { companyId_assetCode: { companyId, assetCode: a.code } },
    });
    if (!existing) {
      const created = await prisma.asset.create({
        data: {
          companyId,
          assetCode: a.code,
          name: a.name,
          description: `${a.brand} ${a.model} — ${a.locationNote}`,
          category: a.category,
          brand: a.brand,
          model: a.model,
          serialNumber: `SN-${a.code}`,
          purchaseDate: addDays(now, -a.purchaseDaysAgo),
          purchaseCost: a.purchaseCost,
          condition: a.condition,
          status: a.status,
          assignedEmployeeId: assignedEmpId,
        },
      });
      createdAssets++;

      if (assignedEmpId) {
        await prisma.assetAssignment.create({
          data: {
            companyId,
            assetId: created.id,
            employeeId: assignedEmpId,
            assignedDate: addDays(now, -60),
            assignedById: ownerUserId,
            status: "ACTIVE",
            conditionAtAssignment: a.condition,
            notes: `Initial demo allocation (${a.locationNote})`,
          },
        });
      }

      // Add historical returned assignment on available assets
      if (a.code === "PPW-AST-005" || a.code === "PPW-AST-023") {
        const prevEmp = empByEmail.get("kunal.shinde@pioneerworks.demo")!;
        await prisma.assetAssignment.create({
          data: {
            companyId,
            assetId: created.id,
            employeeId: prevEmp.id,
            assignedDate: addDays(now, -180),
            returnDate: addDays(now, -30),
            assignedById: ownerUserId,
            returnedById: payalUserId,
            status: "RETURNED",
            conditionAtAssignment: AssetCondition.EXCELLENT,
            conditionAtReturn: AssetCondition.GOOD,
            notes: "Issued for batch tooling setup",
            returnNotes: "Returned in good condition",
          },
        });
      }

      // Add maintenance ticket for damaged / under-maintenance assets
      if (a.status === AssetStatus.UNDER_MAINTENANCE) {
        await prisma.assetMaintenance.create({
          data: {
            companyId,
            assetId: created.id,
            ticketNumber: `MNT-${a.code}`,
            issueDescription:
              a.code === "PPW-AST-008"
                ? "Damaged hinge and display flicker reported after field inspection"
                : "Chuck bearing wear and overheating under continuous load",
            priority: "HIGH",
            status: "IN_PROGRESS",
            assignedTechnician: "Akash Joshi",
            vendor: a.brand,
            cost: 4500,
            createdById: ownerUserId,
          },
        });
      }
    }
  }
  console.log(`   ✓ Assets ready: ${ASSET_CATALOG.length} defined (${createdAssets} newly created)`);

  // ── 9. Tasks (20 Realistic Tasks across all departments) ──────────────────
  let createdTasks = 0;
  for (const t of TASK_LIST) {
    const existing = await prisma.task.findUnique({
      where: { companyId_taskCode: { companyId, taskCode: t.code } },
    });
    if (!existing) {
      const assignedEmp = empByEmail.get(t.assignedEmail)!;
      const createdByUserId = userByEmail.get(t.createdByEmail) ?? payalUserId;
      const reviewerEmpId = t.reviewerEmail ? empByEmail.get(t.reviewerEmail)?.id ?? null : null;
      const deptId = deptMap.get(t.department)!;

      const created = await prisma.task.create({
        data: {
          companyId,
          taskCode: t.code,
          title: t.title,
          description: t.description,
          category: t.department.toUpperCase(),
          priority: t.priority,
          status: t.status,
          progress: t.progress,
          startDate: addDays(now, -7),
          dueDate: addDays(now, t.dueDaysOffset),
          completedAt: t.status === TaskStatus.COMPLETED ? now : null,
          departmentId: deptId,
          assignedEmployeeId: assignedEmp.id,
          createdById: createdByUserId,
          reviewerId: reviewerEmpId,
          reviewFeedback: t.reviewFeedback ?? null,
        },
      });
      createdTasks++;

      if (t.comment) {
        await prisma.taskComment.create({
          data: {
            companyId,
            taskId: created.id,
            userId: assignedEmp.userId ?? createdByUserId,
            content: t.comment,
          },
        });
      }
      await prisma.taskActivity.create({
        data: {
          companyId,
          taskId: created.id,
          action: "CREATED",
          details: `Task assigned to ${t.assignedEmail}`,
          actorId: createdByUserId,
          actorName: t.createdByEmail,
        },
      });
    }
  }
  console.log(`   ✓ Tasks ready: ${TASK_LIST.length} defined (${createdTasks} newly created)`);

  // ── 10. Payroll (Demo Salary Structures, Draft & Finalized Payslip) ───────
  const salarySpecs = [
    { email: "rahul.deshmukh@pioneerworks.demo", basic: 28000, hra: 11200, conv: 2000, med: 1500, spec: 2300, pf: 1800, pt: 200 },
    { email: "siddharth.kulkarni@pioneerworks.demo", basic: 55000, hra: 22000, conv: 3000, med: 2000, spec: 8000, pf: 1800, pt: 200 },
    { email: "nisha.mehta@pioneerworks.demo", basic: 36000, hra: 14400, conv: 2000, med: 1500, spec: 4100, pf: 1800, pt: 200 },
    { email: "amit.patil@pioneerworks.demo", basic: 40000, hra: 16000, conv: 2500, med: 1500, spec: 5000, pf: 1800, pt: 200 },
    { email: "sneha.kulkarni@pioneerworks.demo", basic: 60000, hra: 24000, conv: 3000, med: 2000, spec: 11000, pf: 1800, pt: 200 },
  ];
  for (const s of salarySpecs) {
    const emp = empByEmail.get(s.email)!;
    const exists = await prisma.salaryStructure.findFirst({
      where: { companyId, employeeId: emp.id, status: "ACTIVE" },
    });
    if (!exists) {
      const gross = s.basic + s.hra + s.conv + s.med + s.spec;
      const totalDed = s.pf + s.pt;
      await prisma.salaryStructure.create({
        data: {
          companyId,
          employeeId: emp.id,
          basicSalary: s.basic,
          hra: s.hra,
          conveyance: s.conv,
          medical: s.med,
          special: s.spec,
          grossSalary: gross,
          pfDeduction: s.pf,
          ptDeduction: s.pt,
          totalDeductions: totalDed,
          netSalary: gross - totalDed,
          status: "ACTIVE",
        },
      });
    }
  }

  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const payMonth = prevMonthDate.getMonth() + 1;
  const payYear = prevMonthDate.getFullYear();

  // Finalized PAID payroll + Payslip for Rahul Deshmukh
  const existingRahulPayroll = await prisma.payroll.findUnique({
    where: {
      companyId_employeeId_month_year: { companyId, employeeId: rahul.id, month: payMonth, year: payYear },
    },
  });
  if (!existingRahulPayroll) {
    const paidPayroll = await prisma.payroll.create({
      data: {
        companyId,
        payrollCode: `PAY-${payYear}-${String(payMonth).padStart(2, "0")}-0001`,
        employeeId: rahul.id,
        departmentId: deptMap.get("Operations")!,
        month: payMonth,
        year: payYear,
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
        totalWorkingDays: 24,
        presentDays: 24,
        processedById: payalUserId,
        processedAt: now,
        approvedById: ownerUserId,
        approvedAt: now,
        paymentDate: now,
        remarks: "Demo finalized sample payslip",
      },
    });
    await prisma.payslip.create({
      data: {
        payrollId: paidPayroll.id,
        payslipNumber: `PS-${payYear}-${String(payMonth).padStart(2, "0")}-0001`,
      },
    });
  }

  // Draft Payroll with Unpaid Leave for Nisha Mehta + Draft Payroll with Approved Overtime for Siddharth
  const nisha = empByEmail.get("nisha.mehta@pioneerworks.demo")!;
  const existingNishaDraft = await prisma.payroll.findUnique({
    where: {
      companyId_employeeId_month_year: { companyId, employeeId: nisha.id, month: now.getMonth() + 1, year: now.getFullYear() },
    },
  });
  if (!existingNishaDraft) {
    await prisma.payroll.create({
      data: {
        companyId,
        payrollCode: `PAY-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-0002`,
        employeeId: nisha.id,
        departmentId: deptMap.get("Finance")!,
        month: now.getMonth() + 1,
        year: now.getFullYear(),
        status: "DRAFT",
        basicSalary: 36000,
        hra: 14400,
        conveyance: 2000,
        medical: 1500,
        special: 4100,
        grossSalary: 58000,
        pfDeduction: 1800,
        ptDeduction: 200,
        unpaidLeaveDeduction: 2000,
        totalDeductions: 4000,
        netSalary: 54000,
        totalWorkingDays: 24,
        presentDays: 23,
        unpaidLeaveDays: 1,
        processedById: payalUserId,
        remarks: "Demo draft payroll with 1 unpaid leave day",
      },
    });
  }

  const siddharth = empByEmail.get("siddharth.kulkarni@pioneerworks.demo")!;
  const existingSidDraft = await prisma.payroll.findUnique({
    where: {
      companyId_employeeId_month_year: { companyId, employeeId: siddharth.id, month: now.getMonth() + 1, year: now.getFullYear() },
    },
  });
  if (!existingSidDraft) {
    await prisma.payroll.create({
      data: {
        companyId,
        payrollCode: `PAY-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-0003`,
        employeeId: siddharth.id,
        departmentId: deptMap.get("Engineering")!,
        month: now.getMonth() + 1,
        year: now.getFullYear(),
        status: "DRAFT",
        basicSalary: 55000,
        hra: 22000,
        conveyance: 3000,
        medical: 2000,
        special: 8000,
        otherAllowances: 1500,
        grossSalary: 91500,
        pfDeduction: 1800,
        ptDeduction: 200,
        totalDeductions: 2000,
        netSalary: 89500,
        totalWorkingDays: 24,
        presentDays: 24,
        processedById: payalUserId,
        remarks: "Demo draft payroll including approved overtime allowance (90 mins)",
      },
    });
  }

  // ── 11. Attendance & Leave Settings ───────────────────────────────────────
  await prisma.companyAttendanceSetting.upsert({
    where: { companyId },
    update: {},
    create: {
      companyId,
      timezone: "Asia/Kolkata",
      gracePeriodMinutes: 10,
      defaultBreakMinutes: 60,
      workingDays: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"],
    },
  });

  await prisma.companyLeaveSetting.upsert({
    where: { companyId },
    update: {},
    create: {
      companyId,
      leaveYearStart: "JANUARY",
      allowCarryForward: true,
      maxCarryForwardDays: 10,
    },
  });

  console.log(`   ✓ Payroll demo records & company settings ready.`);
  console.log(`\n✅ Pioneer Precision Works dataset seed finished idempotently!\n`);
}

if (process.env.DRY_RUN !== "true") {
  runPioneerSeed()
    .catch((e) => {
      console.error("❌ Seed failed:", e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
