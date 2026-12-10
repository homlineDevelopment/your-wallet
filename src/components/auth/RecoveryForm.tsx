"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { resetRecoveredPassword } from "@/app/auth/recovery/actions";
import PasswordField from "@/components/ui/PasswordField";
import SubmitButton from "@/components/ui/SubmitButton";

export default function RecoveryForm({ tokenHash }: { tokenHash: string }) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);
  useEffect(() => { window.history.replaceState(null, "", "/auth/recovery"); }, []);
  function submit(form: FormData) {
    if (busy.current) return;
    busy.current = true; setError("");
    startTransition(async () => {
      try {
        const result = await resetRecoveredPassword({ tokenHash, password: String(form.get("password") ?? ""), confirm: String(form.get("confirm") ?? "") });
        setError(result.message);
      } catch (error) { unstable_rethrow(error); setError("Unable to confirm the change. Try signing in, or ask for a new reset email."); }
      finally { busy.current = false; }
    });
  }
  return <form action={submit} className="mt-6 space-y-4">
    <PasswordField id="new-password" name="password" label="New password" autoComplete="new-password" required minLength={8} maxLength={128} disabled={pending} autoFocus />
    <p className="text-xs leading-relaxed text-zinc-400">Use 8–128 characters with uppercase, lowercase, a number and a symbol.</p>
    <PasswordField id="confirm-password" name="confirm" label="Confirm password" autoComplete="new-password" required minLength={8} maxLength={128} disabled={pending} />
    {error && <p role="alert" className="notice-error">{error}</p>}
    <SubmitButton loading={pending} loadingText="Changing password…">Save new password</SubmitButton>
  </form>;
}
