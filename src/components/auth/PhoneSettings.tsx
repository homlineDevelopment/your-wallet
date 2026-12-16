"use client";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { savePhoneLogin } from "@/app/dashboard/account/actions";
import TextField from "@/components/ui/TextField";
import SubmitButton from "@/components/ui/SubmitButton";

export default function PhoneSettings({ phone }: { phone: string }) {
  const [value, setValue] = useState(phone);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true; setResult(null);
    startTransition(async () => {
      try { setResult(await savePhoneLogin({ phone: value })); }
      catch { setResult({ ok: false, message: "Could not save your phone number. Please retry." }); }
      finally { inFlight.current = false; }
    });
  }
  return <form onSubmit={submit} className="space-y-4"><p className="text-xs leading-relaxed text-zinc-400">Use your phone number or email with the same password. This does not enable SMS login; account recovery stays on email.</p>{result && <p role={result.ok ? "status" : "alert"} className={result.ok ? "notice-info" : "notice-error"}>{result.message}</p>}<TextField id="account-phone" type="tel" label="Phone number" autoComplete="tel" inputMode="tel" value={value} onChange={e => setValue(e.target.value)} maxLength={40} disabled={pending} placeholder="98765 43210" hint="Indian numbers use +91 by default. Include +country code for other countries." /><SubmitButton loading={pending} loadingText="Saving...">Save phone number</SubmitButton></form>;
}
