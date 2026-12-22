"use client";

import { useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { deleteWallet } from "@/app/dashboard/wallet-actions";
import TextField from "@/components/ui/TextField";
import FinanceDialog from "@/components/finance/FinanceDialog";
import type { BankRecord } from "./MyBanks";

export default function DeleteWalletDialog({ wallet, onClose, onDeleted }: {
  wallet: BankRecord; onClose: () => void; onDeleted: (message: string) => void;
}) {
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  function remove() {
    if (busy.current || confirmation !== "delete") return;
    busy.current = true; setError("");
    startTransition(async () => {
      try {
        const result = await deleteWallet({ walletId: wallet.id, confirmation });
        if (result.ok) onDeleted(result.message); else setError(result.message);
      } catch (error) { unstable_rethrow(error); setError("Connection interrupted. Refresh to check your wallets before retrying."); }
      finally { busy.current = false; }
    });
  }
  return <FinanceDialog title="Delete wallet?" description="This permanently deletes this wallet, its recorded balance, transactions, savings goals and payment history. This cannot be undone." busy={pending} onClose={onClose}>
    <p className="mb-5 break-words rounded-xl border border-white/10 bg-black/20 p-4 text-sm font-semibold">{wallet.name}</p>
    <div className="mb-5"><TextField id="delete-wallet-confirmation" label='Type "delete" to confirm' autoComplete="off" autoCapitalize="none" spellCheck={false} value={confirmation} onChange={event => { setConfirmation(event.target.value); setError(""); }} disabled={pending} /></div>
    {error && <p role="alert" className="notice-error mb-4">{error}</p>}
    <div className="flex flex-col-reverse gap-2 sm:flex-row">
      <button type="button" autoFocus disabled={pending} onClick={onClose} className="btn-secondary flex-1">Keep wallet</button>
      <button type="button" disabled={pending || confirmation !== "delete"} onClick={remove} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-50">{pending ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}{pending ? "Deleting…" : "Delete wallet"}</button>
    </div>
  </FinanceDialog>;
}
