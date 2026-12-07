import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, ArrowLeft, Send } from "lucide-react";
import { AuthLayout } from "../components/auth/AuthLayout";
import { AuthInput } from "../components/auth/AuthInput";
import { AuthButton } from "../components/auth/AuthButton";
import { AuthAlert } from "../components/auth/AuthAlert";
import { authService } from "../services/authService";

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErrorMessage("Please enter a valid work email address.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await authService.forgotPassword({ email: email.trim().toLowerCase() });
      setSuccessMessage(res.message);
    } catch (err: any) {
      setErrorMessage(err?.message || "Unable to process password reset request.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Forgot password"
      subtitle="Request a single-use password reset token"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errorMessage && (
          <AuthAlert type="error" message={errorMessage} onClose={() => setErrorMessage("")} />
        )}
        {successMessage && (
          <AuthAlert type="success" message={successMessage} />
        )}

        <AuthInput
          label="Work Email"
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="name@pioneerworks.demo"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          icon={<Mail className="w-4 h-4" />}
        />

        <AuthButton isLoading={isLoading}>
          <span>Send Reset Instructions</span>
          <Send className="w-4 h-4 ml-2" />
        </AuthButton>

        <div className="pt-3 border-t border-[#eadbd2]/60 flex items-center justify-between text-xs text-[#77716e]">
          <Link to="/login" className="text-[#f47b5b] font-semibold hover:underline inline-flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Sign In</span>
          </Link>
          <Link to="/reset-password" className="text-[#252525] font-medium hover:underline">
            Have a reset token?
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
};
