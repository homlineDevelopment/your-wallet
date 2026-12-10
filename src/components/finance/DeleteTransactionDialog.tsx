"use client";

import { useRef, useState, useTransition } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { deleteTransaction } from "@/app/dashboard/transaction-actions";
import { formatDate, formatMoney } from "@/lib/finance/money";
import type { TransactionRecord } from "@/lib/finance/types";
import FinanceDialog from "./FinanceDialog";

export default function DeleteTransactionDialog({ bankId, transaction, onClose, onDeleted }: {
  bankId: string; transaction: TransactionRecord; onClose: () => void; onDeleted: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);
  const [error, setError] = useState("");
  function remove() {
    if (inFlight.current) return;
    inFlight.current = true; setError("");
    startTransition(async () => {
      try {
        const result = await deleteTransaction({ bankId, transactionId: transaction.transaction_id, updatedAt: transaction.updated_at });
        if (result.ok) onDeleted(); else setError(result.message);
      } catch { setError("Connection interrupted. Refresh to check the transaction or retry."); }
      finally { inFlight.current = false; }
    });
  }
  return <FinanceDialog title="Delete transaction?" description="This removes the transaction from history and recalculates your totals. The stored record is retained as a soft deletion." busy={pending} onClose={onClose}>
    <div className="mb-5 rounded-xl border border-white/10 bg-black/30 p-4">
      <p className="break-words text-sm font-medium">{transaction.activity}</p>
      <p className="mt-2 text-xs text-zinc-500">{formatDate(transaction.transaction_date)} · {transaction.transaction_type}</p>
      <p className="mt-3 font-mono text-lg tabular-nums">{formatMoney(transaction.amount)}</p>
    </div>
    {error && <p role="alert" className="notice-error mb-4">{error}</p>}
    <div className="flex flex-col-reverse gap-2 sm:flex-row">
      <button type="button" autoFocus onClick={onClose} disabled={pending} className="btn-secondary flex-1">Keep transaction</button>
      <button type="button" onClick={remove} disabled={pending} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25 disabled:opacity-50">{pending ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}{pending ? "Deleting…" : "Delete transaction"}</button>
    </div>
  </FinanceDialog>;
}
