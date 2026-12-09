import React, { useState } from "react";
import {
  Settings,
  Shield,
  Building2,
  KeyRound,
  CheckCircle,
  Lock,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { PageContainer, PageHeader } from "../components/common";
import { formatRoleLabel } from "../utils/roleLabels";
import { authService } from "../services/authService";

const ROLE_PERMISSIONS: Record<string, string[]> = {
  OWNER: [
    "Complete company workspace administration",
    "User management & role provisioning across all company tiers",
    "Employee creation, editing, and status management",
    "Department and designation structure configuration",
    "Company shift templates and shift assignment rules",
    "Attendance oversight and leave executive review",
    "Payroll review & finalization authorization",
    "Cross-department analytics, company policies & immutable audit logs",
  ],
  HR_ADMIN: [
    "Full employee lifecycle and onboarding management",
    "Provision employee, supervisor & department manager login accounts",
    "Department and designation operational administration",
    "Attendance review and authorized attendance corrections",
    "Leave type setup, balance allocations, and final HR approvals",
    "Salary structure & payroll draft preparation (requires Owner finalization)",
    "HR compliance reports and authorized exports",
  ],
  DEPARTMENT_MANAGER: [
    "Assigned department employee & staffing oversight",
    "Department attendance monitoring and shift assignments",
    "Department leave review and recommendations to HR",
    "Department task creation, assignment, and workload tracking",
    "Department-scoped operational reports",
  ],
  SUPERVISOR: [
    "Supervised team attendance tracking",
    "Assigned team shift schedule inspection",
    "First-stage subordinate leave request reviews",
    "Assigned team task monitoring & asset handovers/returns",
  ],
  EMPLOYEE: [
    "Personal profile and permitted contact updates",
    "Real-time clock-in and clock-out with worked hour calculation",
    "Correction request submissions for missed punches",
    "Personal leave balance tracking and leave submissions",
    "Personal assigned tasks, allocated assets & finalized payslips",
    "In-app notifications for request status updates",
  ],
};

export const SettingsPage: React.FC = () => {
  const { user, logout } = useAuth();
  const currentRole = user?.role || "EMPLOYEE";
  const roleDisplay = formatRoleLabel(currentRole);
  const permissions = ROLE_PERMISSIONS[currentRole] || ROLE_PERMISSIONS.EMPLOYEE;

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError("");
    setPwSuccess("");

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwError("All password fields are required.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New password and confirmation do not match.");
      return;
    }

    setPwSaving(true);
    try {
      const res = await authService.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setPwSuccess(res.message || "Password updated. Other sessions revoked.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: unknown) {
      const eObj = err as { message?: string };
      setPwError(eObj?.message || "Failed to update password.");
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Workspace & Account Settings"
        subtitle="Review your profile credentials, authorized permissions, and multi-tenant security scope."
        icon={<Settings className="w-5 h-5" />}
        breadcrumbs={[
          { label: "Dashboard", to: "/dashboard" },
          { label: "Settings" },
        ]}
        badges={
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#fff0e8] text-[#f47b5b] border border-[#eadbd2]">
            <Shield className="w-3.5 h-3.5" />
            {roleDisplay}
          </span>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Profile Card */}
        <div className="bg-white border border-[#eadbd2] rounded-[22px] p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#f47b5b] to-[#f9a489] text-white flex items-center justify-center font-bold text-lg shadow-xs">
              {user?.name?.charAt(0).toUpperCase() || "U"}
            </div>
            <div className="min-w-0">
              <h2 className="font-heading font-bold text-base text-[#252525] truncate">{user?.name}</h2>
              <span className="text-xs text-[#77716e] truncate block">{user?.email}</span>
            </div>
          </div>

          <div className="pt-3 border-t border-[#eadbd2] space-y-2.5 text-xs">
            <div className="flex justify-between items-center py-1">
              <span className="text-[#77716e]">Account Status:</span>
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 text-[11px]">
                <CheckCircle className="w-3 h-3" />
                {user?.status || "ACTIVE"}
              </span>
            </div>

            <div className="flex justify-between items-center py-1">
              <span className="text-[#77716e]">Assigned Role:</span>
              <span className="font-semibold text-[#f47b5b]">{roleDisplay}</span>
            </div>

            {user?.departmentName && (
              <div className="flex justify-between items-center py-1">
                <span className="text-[#77716e]">Department:</span>
                <span className="font-semibold text-[#252525]">{user.departmentName}</span>
              </div>
            )}

            <div className="flex justify-between items-center py-1">
              <span className="text-[#77716e]">User ID:</span>
              <code className="bg-[#fff7f2] border border-[#eadbd2] text-[#252525] px-2 py-0.5 rounded text-[11px] font-mono">
                {user?.id?.slice(0, 12)}...
              </code>
            </div>
          </div>
        </div>

        {/* Company Workspace Card */}
        <div className="bg-white border border-[#eadbd2] rounded-[22px] p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#fff0e8] text-[#f47b5b] flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-heading font-bold text-base text-[#252525]">Company Scope</h2>
              <span className="text-xs text-[#77716e]">Multi-tenant isolation</span>
            </div>
          </div>

          <div className="pt-3 border-t border-[#eadbd2] space-y-2.5 text-xs">
            <div className="flex justify-between items-center py-1">
              <span className="text-[#77716e]">Workspace:</span>
              <span className="font-semibold text-[#252525]">{user?.companyName || "Workspace"}</span>
            </div>

            <div className="flex justify-between items-center py-1">
              <span className="text-[#77716e]">Access Scope:</span>
              <span className="font-semibold text-[#252525]">{user?.scope || "OWN"}</span>
            </div>

            <div className="flex justify-between items-center py-1">
              <span className="text-[#77716e]">Tenant ID:</span>
              <code className="bg-[#fff7f2] border border-[#eadbd2] text-[#252525] px-2 py-0.5 rounded text-[11px] font-mono">
                {user?.companyId?.slice(0, 12)}...
              </code>
            </div>

            <div className="flex justify-between items-center py-1">
              <span className="text-[#77716e]">Isolation Policy:</span>
              <span className="text-[#23855b] font-medium">Tenant Enforced</span>
            </div>
          </div>
        </div>

        {/* Security & Password Card */}
        <div className="bg-white border border-[#eadbd2] rounded-[22px] p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#fff0e8] text-[#f47b5b] flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-heading font-bold text-base text-[#252525]">Change Password</h2>
              <span className="text-xs text-[#77716e]">Revokes older active sessions</span>
            </div>
          </div>

          <form onSubmit={handlePasswordChange} className="space-y-2.5 text-xs">
            {pwError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{pwError}</span>
              </div>
            )}
            {pwSuccess && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-between gap-2">
                <span>{pwSuccess}</span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="underline font-semibold shrink-0 cursor-pointer"
                >
                  Re-login
                </button>
              </div>
            )}
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              className="w-full px-3 py-2 rounded-xl border border-[#eadbd2] bg-[#fffcfb] focus:outline-none focus:border-[#f47b5b]"
            />
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New strong password"
              className="w-full px-3 py-2 rounded-xl border border-[#eadbd2] bg-[#fffcfb] focus:outline-none focus:border-[#f47b5b]"
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              className="w-full px-3 py-2 rounded-xl border border-[#eadbd2] bg-[#fffcfb] focus:outline-none focus:border-[#f47b5b]"
            />
            <button
              type="submit"
              disabled={pwSaving}
              className="w-full py-2 px-3 rounded-xl bg-[#f47b5b] text-white font-semibold hover:bg-[#e96849] transition-colors flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {pwSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
              <span>Update Password</span>
            </button>
          </form>
        </div>
      </div>

      {/* Role Permissions Matrix */}
      <div className="bg-white border border-[#eadbd2] rounded-[24px] p-6 shadow-xs">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-9 h-9 rounded-xl bg-[#fff0e8] text-[#f47b5b] flex items-center justify-center">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-heading font-bold text-base text-[#252525]">
              Active Role Capabilities — {roleDisplay}
            </h2>
            <p className="text-xs text-[#77716e]">
              Based on your company RBAC security matrix, your account is permitted to perform the following:
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
          {permissions.map((perm, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2.5 p-3 rounded-xl bg-[#fff7f2] border border-[#eadbd2]/80 text-xs text-[#252525]"
            >
              <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <span>{perm}</span>
            </div>
          ))}
        </div>
      </div>
    </PageContainer>
  );
};
