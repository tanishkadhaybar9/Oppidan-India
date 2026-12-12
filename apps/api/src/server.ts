import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import authRoutes from "./auth/auth.routes.js";
import departmentRoutes from "./departments/department.routes.js";
import designationRoutes from "./designations/designation.routes.js";
import employeeRoutes from "./employees/employee.routes.js";
import shiftRoutes from "./shifts/shift.routes.js";
import shiftAssignmentRoutes from "./shiftAssignments/shiftAssignment.routes.js";
import attendanceRoutes from "./attendance/attendance.routes.js";
import leaveRoutes from "./leave/leave.routes.js";
import assetRoutes from "./assets/asset.routes.js";
import taskRoutes from "./tasks/task.routes.js";
import payrollRoutes from "./payroll/payroll.routes.js";
import reportRoutes from "./reports/reports.routes.js";
import auditRoutes from "./audit/audit.routes.js";
import settingsRoutes from "./settings/settings.routes.js";
import notificationRoutes from "./notifications/notification.routes.js";
import userRoutes from "./users/user.routes.js";
import healthRoutes from "./health/health.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { generalRateLimiter } from "./middleware/rateLimiter.js";
import { requestProfiler } from "./middleware/requestProfiler.js";
import { csrfProtection } from "./middleware/csrf.js";
import { openApiSpec } from "./docs/openapi.js";

const app = express();
const PORT = process.env.PORT || 5000;
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";
const allowedFrontendOrigins = FRONTEND_URL.split(",")
  .map((url) => url.trim().replace(/\/$/, ""))
  .filter(Boolean);

// Security headers with Helmet
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

// CORS with credentials support (Supports dynamic localhost ports, Render, Vercel & configured frontend URLs)
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like curl, Postman, mobile apps, server-to-server)
      if (!origin) return callback(null, true);

      const normalizedOrigin = origin.replace(/\/$/, "");
      const isAllowed =
        allowedFrontendOrigins.includes(normalizedOrigin) ||
        /^https:\/\/.*\.onrender\.com$/.test(normalizedOrigin) ||
        /^https:\/\/.*\.vercel\.app$/.test(normalizedOrigin) ||
        /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalizedOrigin);

      if (isAllowed) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "X-CSRF-Token"],
  })
);

// Request profiler and latency tracker
app.use(requestProfiler);

// General request rate limiter
app.use(generalRateLimiter);

// Body, Cookie, and CSRF Parsers/Protection
app.use(express.json());
app.use(cookieParser(process.env.COOKIE_SECRET));
app.use(csrfProtection);

// Swagger / OpenAPI Documentation
app.get("/api/docs.json", (_req, res) => {
  res.json(openApiSpec);
});
app.get("/api/docs", (_req, res) => {
  res.setHeader("Content-Type", "text/html");
  res.send(`<!doctype html>
<html>
  <head>
    <title>Pioneer ERMS API Docs</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>
      window.onload = () => SwaggerUIBundle({ url: '/api/docs.json', dom_id: '#swagger-ui' });
    </script>
  </body>
</html>`);
});

// Health & Diagnostics
app.use("/api/health", healthRoutes);

// Authentication Routes
app.use("/api/auth", authRoutes);

// Resource Routes
app.use("/api/departments", departmentRoutes);
app.use("/api/designations", designationRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/shifts", shiftRoutes);
app.use("/api/shift-assignments", shiftAssignmentRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/leave", leaveRoutes);
app.use("/api/assets", assetRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/payroll", payrollRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/audit-logs", auditRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/users", userRoutes);

// 404 handler
app.use(notFoundHandler);

// Centralized error handler
app.use(errorHandler);

// Start server
if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => {
    console.log(`ERMS API running on http://localhost:${PORT}`);
  });
}

export default app;