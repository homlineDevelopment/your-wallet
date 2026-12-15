import type { Metadata } from "next";
import { Suspense } from "react";
import AuthShell from "@/components/auth/AuthShell";
import LoginForm from "@/components/auth/LoginForm";
import LoginStatus from "@/components/auth/LoginStatus";

export const metadata: Metadata = { title: "Sign in — Your Wallet" };

export default function LoginPage() {
  return (
    <AuthShell premium>
      <Suspense fallback={<LoginForm />}><LoginStatus /></Suspense>
    </AuthShell>
  );
}
