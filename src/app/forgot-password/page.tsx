import type { Metadata } from "next";
import AuthShell from "@/components/auth/AuthShell";
import ForgotPasswordForm from "@/components/auth/ForgotPasswordForm";

export const metadata: Metadata = { title: "Forgot password — Pockwall", robots: { index: false, follow: false } };

export default function ForgotPasswordPage() {
  return <AuthShell premium><h1 className="auth-title">Forgot password?</h1><p className="auth-copy">Enter your account email and we’ll send you a link to choose a new password.</p><ForgotPasswordForm /></AuthShell>;
}
