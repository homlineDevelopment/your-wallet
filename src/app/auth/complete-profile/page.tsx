import { redirect } from "next/navigation";
import AuthShell from "@/components/auth/AuthShell";
import SubmitButton from "@/components/ui/SubmitButton";
import TextField from "@/components/ui/TextField";
import { requireActiveAccount } from "@/lib/auth/roles";
import { completeProfile } from "../actions";

export default async function CompleteProfile({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { role } = await requireActiveAccount();
  if (role === "ADMIN") redirect("/admin/dashboard");
  const { error } = await searchParams;
  return <AuthShell>
    <h1 className="auth-title">Complete your profile</h1>
    <p className="auth-copy">Your email is verified. Add your name to finish setting up your account. Use your email to sign in.</p>
    {error && <p role="alert" className="notice-error mt-4">Unable to save this profile. Check your name or retry later.</p>}
    <form action={completeProfile} className="mt-6 space-y-4">
      <TextField id="full_name" label="Full name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" />
      <SubmitButton>Save profile</SubmitButton>
    </form>
  </AuthShell>;
}
