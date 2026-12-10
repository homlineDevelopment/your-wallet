import type { Metadata } from "next";
import Link from "next/link";
import AuthShell from "@/components/auth/AuthShell";
import RecoveryForm from "@/components/auth/RecoveryForm";

export const metadata: Metadata = { title: "Reset password — Your Wallet", referrer: "no-referrer", robots: { index: false, follow: false } };

export default async function RecoveryPage({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string }> }) {
  const params = await searchParams;
  const token = typeof params.token_hash === "string" && /^[a-f0-9]{32,256}$/i.test(params.token_hash) && params.type === "recovery" ? params.token_hash : "";
  return <AuthShell premium><h1 className="auth-title">Choose a new password</h1>{token ? <><p className="auth-copy">Set a strong password for your Your Wallet account.</p><RecoveryForm tokenHash={token} /></> : <><p className="auth-copy">Open the secure link in your password reset email. If the link is missing or expired, ask an administrator for a new email.</p><Link className="auth-link mt-6 inline-block text-sm" href="/login">Back to sign in</Link></>}</AuthShell>;
}
