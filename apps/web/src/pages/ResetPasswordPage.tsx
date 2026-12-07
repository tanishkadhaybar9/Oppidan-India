import React, { useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { KeyRound, ArrowLeft, CheckCircle2 } from "lucide-react";
import { AuthLayout } from "../components/auth/AuthLayout";
import { AuthInput } from "../components/auth/AuthInput";
import { PasswordInput } from "../components/auth/PasswordInput";
import { PasswordStrength } from "../components/auth/PasswordStrength";
import { AuthButton } from "../components/auth/AuthButton";
import { AuthAlert } from "../components/auth/AuthAlert";
import { authService } from "../services/authService";

export const ResetPasswordPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [token, setToken] = useState(searchParams.get("token") || "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!token.trim()) {
      setErrorMessage("Reset token is required.");
      return;
    }
    if (password.length < 8) {
      setErrorMessage("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await authService.resetPassword({
        token: token.trim(),
        password,
        confirmPassword,
      });
      setSuccessMessage(res.message);
      setTimeout(() => navigate("/login"), 2000);
    } catch (err: any) {
      setErrorMessage(err?.message || "Failed to reset password.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Reset password"
      subtitle="Enter your reset token and choose a strong new password"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errorMessage && (
          <AuthAlert type="error" message={errorMessage} onClose={() => setErrorMessage("")} />
        )}
        {successMessage && (
          <AuthAlert type="success" message={successMessage} />
        )}

        <AuthInput
          label="Reset Token"
          id="token"
          name="token"
          type="text"
          placeholder="Paste single-use reset token"
          required
          value={token}
          onChange={(e) => setToken(e.target.value)}
          icon={<KeyRound className="w-4 h-4" />}
        />

        <PasswordInput
          label="New Password"
          id="new-password"
          name="new-password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <PasswordStrength password={password} />

        <PasswordInput
          label="Confirm New Password"
          id="confirm-password"
          name="confirm-password"
          autoComplete="new-password"
          placeholder="Re-enter new password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />

        <AuthButton isLoading={isLoading}>
          <span>Reset Password</span>
          <CheckCircle2 className="w-4 h-4 ml-2" />
        </AuthButton>

        <div className="pt-3 border-t border-[#eadbd2]/60 text-center text-xs text-[#77716e]">
          <Link to="/login" className="text-[#f47b5b] font-semibold hover:underline inline-flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
};
