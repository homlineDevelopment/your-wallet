import Link from "next/link";
import AuthShell from "@/components/auth/AuthShell";
import LogoutButton from "@/components/ui/LogoutButton";

export default function AccountUnavailable() {
  return <AuthShell>
    <h1 className="auth-title">Account access unavailable</h1>
    <p className="auth-copy">Your account is currently suspended. Contact your administrator to request a review.</p>
    <div className="mt-6 flex items-center justify-between gap-4"><Link className="auth-link text-xs" href="/login">Back to sign in</Link><LogoutButton /></div>
  </AuthShell>;
}
