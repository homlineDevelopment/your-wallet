"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { saveTransaction } from "@/app/dashboard/transaction-actions";
import { validateTransaction } from "@/lib/finance/validation";
import { indianToday } from "@/lib/finance/money";
import { createRequestId } from "@/lib/request-id";
import type { Field, TransactionRecord, TransactionType } from "@/lib/finance/types";
import TextField from "@/components/ui/TextField";
import SubmitButton from "@/components/ui/SubmitButton";
import FinanceDialog from "./FinanceDialog";

export default function TransactionDialog({ bankId, type, transaction, today, onClose, onSaved }: {
  bankId: string; type: TransactionType; transaction?: TransactionRecord; today: string;
  onClose: () => void; onSaved: () => void;
}) {
  const [activity, setActivity] = useState(transaction?.activity ?? "");
  const [amount, setAmount] = useState(transaction?.amount ?? "");
  const [date, setDate] = useState(transaction?.transaction_date ?? today);
  const [error, setError] = useState<{ message: string; field?: Field } | null>(null);
  const [pending, startTransition] = useTransition();
  const id = useRef<string | null>(transaction?.transaction_id ?? null);
  const inFlight = useRef(false);
  const income = type === "Income";
  useEffect(() => { if (!pending && error?.field) document.getElementById(`transaction-${error.field}`)?.focus(); }, [error, pending]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    id.current ??= createRequestId();
    const input = { bankId, transactionId: id.current, activity, amount, date, type, updatedAt: transaction?.updated_at };
    const parsed = validateTransaction(input, indianToday());
    if (!parsed.ok) { setError(parsed); return; }
    setError(null); inFlight.current = true;
    startTransition(async () => {
      try {
        const result = await saveTransaction(input);
        if (result.ok) onSaved(); else setError(result);
      } catch { setError({ message: "Connection interrupted. Retry this submission or refresh to check whether it was saved." }); }
      finally { inFlight.current = false; }
    });
  }
  return <FinanceDialog title={transaction ? `Edit ${income ? "income" : "expense"}` : income ? "Add Money" : "Add Expense"}
    description={transaction ? "Update the activity, amount or date. Your bank totals will be recalculated." : `Record ${income ? "money received" : "money spent"} in this bank. No folders or categories needed.`} busy={pending} onClose={onClose}>
    <form noValidate onSubmit={submit} className="space-y-4">
      {error && !error.field && <p role="alert" className="notice-error">{error.message}</p>}
      <TextField id="transaction-activity" label="Activity" autoFocus autoComplete="off" maxLength={200} placeholder={income ? "e.g. Salary or freelance payment" : "e.g. Groceries or rent"}
        value={activity} onChange={event => { setActivity(event.target.value); setError(null); }} disabled={pending} error={error?.field === "activity" ? error.message : undefined} />
      <TextField id="transaction-amount" label="Amount (₹)" type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" maxLength={20}
        value={amount} onChange={event => { setAmount(event.target.value); setError(null); }} disabled={pending} error={error?.field === "amount" ? error.message : undefined} hint="INR · Up to two decimal places. Enter without commas." />
      <TextField id="transaction-date" label="Date" type="date" min="0001-01-01" max={indianToday()} value={date}
        onChange={event => { setDate(event.target.value); setError(null); }} disabled={pending} error={error?.field === "date" ? error.message : undefined} hint="Today or a past date · Asia/Kolkata" />
      <div className="flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row">
        <button type="button" onClick={onClose} disabled={pending} className="btn-secondary sm:w-28">Cancel</button>
        <div className="flex-1"><SubmitButton loading={pending} loadingText="Saving…">{transaction ? "Save Changes" : income ? "Add Money" : "Add Expense"}</SubmitButton></div>
      </div>
    </form>
  </FinanceDialog>;
}
