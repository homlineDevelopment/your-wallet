"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { Loader2 } from "lucide-react";
import { renameWallet } from "@/app/dashboard/wallet-actions";
import { normalizeWalletName } from "@/lib/banks/validation";
import TextField from "@/components/ui/TextField";
import FinanceDialog from "@/components/finance/FinanceDialog";
import type { BankRecord } from "./MyBanks";

export default function RenameWalletDialog({ wallet, onClose, onRenamed }: {
  wallet: BankRecord; onClose: () => void; onRenamed: (message: string) => void;
}) {
  const [name, setName] = useState(wallet.name);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const nextName = normalizeWalletName(name);
    if (!nextName) { setError("Enter a wallet name between 1 and 80 characters."); return; }
    if (nextName === wallet.name) { onClose(); return; }
    busy.current = true;
    setError("");
    startTransition(async () => {
      try {
        const result = await renameWallet({ walletId: wallet.id, name: nextName });
        if (result.ok) onRenamed(result.message); else setError(result.message);
      } catch (error) { unstable_rethrow(error); setError("Connection interrupted. Please try saving again."); }
      finally { busy.current = false; }
    });
  }
  return <FinanceDialog title="Rename wallet" description="Choose a new name for this wallet. Your balance and records stay the same." busy={pending} onClose={onClose}>
    <form onSubmit={submit} noValidate>
      <TextField id="rename-wallet-name" label="Wallet name" autoFocus autoComplete="off" maxLength={80}
        value={name} onChange={event => { setName(event.target.value); setError(""); }} disabled={pending} error={error || undefined} />
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row">
        <button type="button" disabled={pending} onClick={onClose} className="btn-secondary flex-1">Cancel</button>
        <button type="submit" disabled={pending || !name.trim()} className="btn-primary flex-1">{pending && <Loader2 size={16} className="animate-spin" />}{pending ? "Saving…" : "Save name"}</button>
      </div>
    </form>
  </FinanceDialog>;
}
