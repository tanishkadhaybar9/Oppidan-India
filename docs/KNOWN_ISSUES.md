# Oppidan ERMS — Known Issues & Operational Notes

**Project**: Employee & Resource Management System (ERMS)  
**Updated**: December 2026

---

## 1. Current Operational & Verification Notes

1. **Pending Local Database Execution for RBAC Hardening**:
   - The Prisma schema migration (`apps/api/prisma/migrations/20261207000000_rbac_hardening/migration.sql`), idempotent seed (`apps/api/prisma/seed.ts`), and automated RBAC security test suite (`apps/api/test-rbac-security.ts`) were authored cleanly on disk, but have not yet been executed against a live PostgreSQL instance from this workstation because Node.js and PostgreSQL are not installed locally. Run `npx prisma migrate deploy`, `npx prisma generate`, `npm run prisma:seed`, and `npm run test:rbac` in a Node + PostgreSQL environment before deploying.
2. **Email Transport for Password Reset**:
   - `POST /api/auth/forgot-password` generates hashed, expiring `PasswordResetToken` records cleanly. Outbound SMTP / transactional email delivery (e.g., SendGrid/AWS SES/Resend) should be wired into `AuthService.forgotPassword` before production launch.
3. **Cold Start Latency on Free-Tier Hosting**:
   - The backend API on Render Web Services may experience a 30–50s spin-up delay after >15 minutes of inactivity.
4. **Optional HR Payroll Finalization Policy**:
   - Currently `PAYROLL_FINALIZE` is assigned strictly to `OWNER`. If a company requires delegating final payroll approval to a secondary authorized reviewer, expose a toggle backed by `Company.policies`.

---

## 2. Planned Future Enhancements

- **Biometric Hardware Integration**: Support physical biometric fingerprint and facial recognition turnstiles via Webhooks.
- **Dynamic Org Chart Visualization**: Interactive SVG tree render of reporting hierarchies directly in the employee directory.
- **Self-Service Payslip Signature**: Digital signature / employee acknowledgement receipt upon payslip issuance.
