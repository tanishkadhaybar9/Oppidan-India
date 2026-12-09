import { z } from "zod";

export const passwordRegex =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{8,}$/;

export const passwordRuleMessage =
  "Password must be at least 8 characters and contain uppercase, lowercase, number, and special character";

export const registerSchema = z
  .object({
    name: z
      .string()
      .min(1, "Full name is required")
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(100, "Full name must not exceed 100 characters"),
    companyName: z
      .string()
      .min(1, "Company name is required")
      .trim()
      .min(2, "Company name must be at least 2 characters")
      .max(100, "Company name must not exceed 100 characters"),
    email: z
      .string()
      .min(1, "Email is required")
      .trim()
      .toLowerCase()
      .email("Please provide a valid work email address"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(100, "Password must not exceed 100 characters")
      .regex(passwordRegex, passwordRuleMessage),
    confirmPassword: z.string().min(1, "Confirm password is required"),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const loginSchema = z.object({
  email: z
    .string()
    .min(1, "Email is required")
    .trim()
    .toLowerCase()
    .email("Please provide a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .min(1, "Email is required")
    .trim()
    .toLowerCase()
    .email("Please provide a valid email address"),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(16, "Invalid password reset token"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(100, "Password must not exceed 100 characters")
      .regex(passwordRegex, passwordRuleMessage),
    confirmPassword: z.string().min(1, "Confirm password is required"),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters")
      .max(100, "New password must not exceed 100 characters")
      .regex(passwordRegex, passwordRuleMessage),
    confirmPassword: z.string().min(1, "Confirm password is required"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "New password must be different from your current password",
    path: ["newPassword"],
  });

export type RegisterValidationInput = z.infer<typeof registerSchema>;
export type LoginValidationInput = z.infer<typeof loginSchema>;
export type ForgotPasswordValidationInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordValidationInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordValidationInput = z.infer<typeof changePasswordSchema>;
