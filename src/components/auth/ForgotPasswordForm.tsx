"use client";

import { useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import Link from "next/link";
import { requestPasswordReset } from "@/app/forgot-password/actions";
import TextField from "@/components/ui/TextField";
import SubmitButton from "@/components/ui/SubmitButton";

export default function ForgotPasswordForm() {
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);
  function submit(form: FormData) {
    if (busy.current) return;
    busy.current = true; setResult(null);
    startTransition(async () => {
      try { setResult(await requestPasswordReset({ email: String(form.get("email") ?? "") })); }
      catch (error) { unstable_rethrow(error); setResult({ ok: false, message: "Connection interrupted. Please try again." }); }
      finally { busy.current = false; }
    });
  }
  return <>
    <form action={submit} className="mt-6 space-y-4">
      <TextField id="reset-email" name="email" label="Account email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required maxLength={254} disabled={pending} autoFocus />
      {result && <p role={result.ok ? "status" : "alert"} className={result.ok ? "notice-info" : "notice-error"}>{result.message}</p>}
      <SubmitButton loading={pending} loadingText="Requesting reset link…">Send reset link</SubmitButton>
    </form>
    <p className="mt-5 text-center text-xs"><Link href="/login" className="auth-link inline-flex min-h-11 items-center">Back to sign in</Link></p>
  </>;
}
