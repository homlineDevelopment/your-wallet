"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { CircleAlert, X, Landmark, Info } from "lucide-react";
import TextField from "@/components/ui/TextField";
import SubmitButton from "@/components/ui/SubmitButton";
import { createBank } from "@/app/dashboard/actions";
import { createRequestId } from "@/lib/request-id";
import { validateBankInput, type BankField } from "@/lib/banks/validation";

type Props = { ownerAge: number | null; onClose: () => void; onCreated: (bankId: string, warning?: string) => void };

export default function CreateBankDialog({ ownerAge, onClose, onCreated }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const requestId = useRef<string | null>(null);
  const inFlight = useRef(false);
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [showAgeInfo, setShowAgeInfo] = useState(false);
  const [error, setError] = useState<{ message: string; field?: BankField } | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    if (!pending && (error?.field === "name" || error?.field === "age")) {
      document.getElementById(error.field === "age" ? "owner-age" : "bank-name")?.focus();
    }
  }, [error, pending]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    requestId.current ??= createRequestId();
    const input = { requestId: requestId.current, name, age };
    const parsed = validateBankInput(input);
    if (!parsed.ok) {
      setError(parsed);
      document.getElementById(parsed.field === "age" ? "owner-age" : "bank-name")?.focus();
      return;
    }
    setError(null);
    inFlight.current = true;
    startTransition(async () => {
      try {
        const result = await createBank(input);
        if (result.ok) onCreated(result.bankId, result.warning);
        else {
          setError(result);
        }
      } catch {
        setError({ message: "The connection was interrupted. Please retry; your submission ID will be reused." });
      } finally { inFlight.current = false; }
    });
  }
  function close() { if (!inFlight.current) onClose(); }

  return <dialog ref={dialogRef} aria-labelledby="create-bank-title" aria-describedby="create-bank-description"
    className="bank-dialog rounded-2xl border border-white/10 bg-zinc-900 p-5 text-foreground shadow-2xl sm:p-6"
    onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
    }}>
    <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-4">
      <h2 id="create-bank-title" className="flex items-center gap-2 text-sm font-semibold"><Landmark size={15} className="text-zinc-400" />Create Wallet</h2>
      <button type="button" disabled={pending} aria-label="Close Create Wallet dialog" onClick={close} className="grid h-8 w-8 place-items-center rounded-lg text-zinc-500 hover:bg-white/5 hover:text-foreground disabled:opacity-40"><X size={17} /></button>
    </div>
    <p id="create-bank-description" className="mb-5 text-xs leading-relaxed text-zinc-400">A private space for your income and expenses. Give it a name that makes sense to you.</p>
    <form onSubmit={submit} noValidate className="space-y-4">
      {error && error.field !== "name" && error.field !== "age" && <p role="alert" className="notice-error"><CircleAlert size={15} className="mt-0.5 shrink-0" />{error.message}</p>}
      <TextField id="bank-name" label="Wallet name" name="bank_name" autoFocus autoComplete="off" maxLength={80} placeholder="e.g. Personal, Business or Family"
        value={name} onChange={e => { setName(e.target.value); setError(null); }} disabled={pending} error={error?.field === "name" ? error.message : undefined} />
      <TextField id="owner-age" label="Owner age or wallet age (optional)" name="owner_age" type="number" inputMode="numeric" min={0} max={120} step={1}
        labelAside={<button type="button" aria-label="About owner age or wallet age" aria-expanded={showAgeInfo} aria-controls="age-info"
          onClick={() => setShowAgeInfo(value => !value)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-zinc-400 transition hover:bg-white/5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-400"><Info size={14} /></button>}
        placeholder={ownerAge === null ? "e.g. 25" : `Current estimate: ${ownerAge}`} value={age} onChange={e => { setAge(e.target.value); setError(null); }} disabled={pending}
        error={error?.field === "age" ? error.message : undefined}
        hint="Enter age in completed years, or leave blank to keep your current age information." />
      <div id="age-info" hidden={!showAgeInfo} className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs leading-relaxed text-zinc-400">
        Enter the owner’s current age to track earnings by their age, or the bank’s age (years since it started) to track earnings by its years of operation. Enter 0 if it started less than a year ago.
        <p className="mt-2">This age reference is shared across all your wallets and is used for estimated age-based earnings. Leave it blank to keep the current reference.</p>
      </div>
      <div className="flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row">
        <button type="button" onClick={close} disabled={pending} className="btn-secondary sm:w-28">Cancel</button>
        <div className="flex-1"><SubmitButton loading={pending} loadingText="Creating wallet…">Create Wallet</SubmitButton></div>
      </div>
    </form>
  </dialog>;
}
