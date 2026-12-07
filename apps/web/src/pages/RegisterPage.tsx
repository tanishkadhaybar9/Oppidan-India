import React from "react";
import { Link } from "react-router-dom";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { AuthLayout } from "../components/auth/AuthLayout";

export const RegisterPage: React.FC = () => {
  return (
    <AuthLayout
      title="Account Provisioning"
      subtitle="Public self-registration is disabled for security"
    >
      <div className="space-y-4 text-left">
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-[#fff0e8] border border-[#eadbd2] text-xs text-[#252525]">
          <ShieldAlert className="w-5 h-5 text-[#f47b5b] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-sm">Controlled Role-Based Onboarding</div>
            <p className="text-[#77716e] leading-relaxed">
              To protect company data and prevent unauthorized privilege escalation, public self-registration is disabled.
              New user accounts and roles are provisioned exclusively by your company Owner.
            </p>
          </div>
        </div>

        <Link
          to="/login"
          className="w-full py-2.5 px-4 rounded-xl bg-[#f47b5b] text-white text-xs font-semibold hover:bg-[#e96849] transition-colors flex items-center justify-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to Sign In</span>
        </Link>
      </div>
    </AuthLayout>
  );
};
