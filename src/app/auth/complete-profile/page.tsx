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
    <p className="auth-copy">Your email is verified. Choose an available username to finish setting up your account.</p>
    {error && <p role="alert" className="notice-error mt-4">Unable to save this profile. Check your details, try another username, or retry later.</p>}
    <form action={completeProfile} className="mt-6 space-y-4">
      <TextField id="full_name" label="Full name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" />
      <TextField id="username" label="Username" name="username" required pattern="[a-z0-9_]{3,30}" minLength={3} maxLength={30} autoComplete="username" hint="3–30 lowercase letters, numbers or underscores." />
      <SubmitButton>Save profile</SubmitButton>
    </form>
  </AuthShell>;
}
