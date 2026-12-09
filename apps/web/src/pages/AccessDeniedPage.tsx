import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ShieldAlert, ArrowLeft, LayoutDashboard } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { formatRoleLabel } from "../utils/roleLabels";

interface AccessDeniedPageProps {
  requiredRoleLabel?: string;
}

export const AccessDeniedPage: React.FC<AccessDeniedPageProps> = ({ requiredRoleLabel }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <div className="min-h-screen bg-[#fff7f2] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-[24px] border border-[#eadbd2] p-8 text-center shadow-lg">
        <div className="w-14 h-14 rounded-2xl bg-[#fff2f2] text-[#c74747] flex items-center justify-center mx-auto mb-4 border border-rose-200">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h1 className="font-heading text-2xl font-bold text-[#252525] mb-2">
          Access Denied
        </h1>
        <p className="text-sm text-[#77716e] mb-3">
          You do not have permission to access this resource or module.
        </p>
        {user && (
          <div className="bg-[#fff7f2] border border-[#eadbd2] rounded-xl p-3.5 text-xs text-[#77716e] mb-6 space-y-1.5 text-left">
            <div className="flex justify-between gap-2">
              <span>Signed in as:</span>
              <span className="font-semibold text-[#252525]">{user.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Current Role:</span>
              <span className="font-semibold text-[#f47b5b]">
                {formatRoleLabel(user.role)} ({user.role})
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Requested Page:</span>
              <code className="font-mono text-[#252525] bg-white px-1.5 py-0.5 rounded border border-[#eadbd2]">
                {location.pathname}
              </code>
            </div>
            {requiredRoleLabel && (
              <div className="flex justify-between gap-2 pt-1 border-t border-[#eadbd2]/60">
                <span>Required Role(s):</span>
                <span className="font-semibold text-[#252525] text-right">
                  {requiredRoleLabel
                    .split(",")
                    .map((r) => formatRoleLabel(r.trim()))
                    .join(", ")}
                </span>
              </div>
            )}
          </div>
        )}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            onClick={() => navigate(-1)}
            className="flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold text-[#77716e] bg-white border border-[#eadbd2] hover:bg-[#fff0e8] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Go Back</span>
          </button>
          <button
            onClick={() => navigate("/dashboard", { replace: true })}
            className="flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold text-white bg-[#f47b5b] hover:bg-[#e96849] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Return to Dashboard</span>
          </button>
        </div>
      </div>
    </div>
  );
};
