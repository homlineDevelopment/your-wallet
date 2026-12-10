import type { Metadata } from "next";
import AuthShell from "@/components/auth/AuthShell";
import LoginForm from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Sign in — Your Wallet" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const message = status === "password-reset" ? "Password updated. Sign in with your new password." : status === "verified" ? "Email verified. You can now sign in." : status === "invalid-link" ? "This verification link is invalid or expired. Try signing in if you already verified your email." : status === "retry" ? "Please try signing in again." : "";
  return (
    <AuthShell premium>
      <LoginForm message={message} />
    </AuthShell>
  );
}
