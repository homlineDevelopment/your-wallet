"use client";

import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import FinanceDialog from "@/components/finance/FinanceDialog";
import TextField from "@/components/ui/TextField";
import SubmitButton from "@/components/ui/SubmitButton";
import { createRequestId } from "@/lib/request-id";
import { formatDate, formatMoney, indianToday } from "@/lib/finance/money";
import { mutatePlanning, findMatchingExpenses } from "@/app/dashboard/planning-actions";
import { validatePlanning } from "@/lib/planning/validation";
import type { Expense, Goal, Occurrence, Payment, PlanningData, PlanningMutation, Frequency } from "@/lib/planning/types";

export type PlanningModal = { mode: "goal-edit"; goal?: Goal } | { mode: "allocation"; goal: Goal; withdraw: boolean }
  | { mode: "goal-cancel" | "goal-history" | "goal-use"; goal: Goal } | { mode: "payment-edit"; payment?: Payment }
  | { mode: "payment-status"; payment: Payment; status: Payment["status"] } | { mode: "payment-history"; payment: Payment }
  | { mode: "pay"; occurrence: Occurrence; payment: Payment };

export default function PlanningDialog({ modal, data, onClose, onSaved }: { modal: PlanningModal; data: PlanningData; onClose: () => void; onSaved: (text: string) => void }) {
  const goal = "goal" in modal ? modal.goal : undefined;
  const payment = "payment" in modal ? modal.payment : undefined;
  const [requestId] = useState(createRequestId);
  const [name, setName] = useState(goal?.name ?? payment?.name ?? "");
  const [description, setDescription] = useState(goal?.description ?? payment?.description ?? "");
  const [bankId, setBank] = useState(goal?.bank_id ?? payment?.bank_id ?? data.balances[0]?.bank_id ?? "");
  const [amount, setAmount] = useState(modal.mode === "goal-use" ? goal!.saved_amount : modal.mode === "pay" ? modal.occurrence.amount : modal.mode === "goal-edit" ? goal?.target_amount ?? "" : modal.mode === "payment-edit" ? payment?.amount ?? "" : "");
  const [date, setDate] = useState(modal.mode === "goal-edit" ? goal?.target_date ?? indianToday() : modal.mode === "payment-edit" ? payment?.next_date ?? indianToday() : indianToday());
  const [initial, setInitial] = useState("0.00");
  const [frequency, setFrequency] = useState<Frequency>(payment?.frequency ?? "MONTHLY");
  const [reminder, setReminder] = useState(payment?.reminder_days ?? 3);
  const [confirmed, setConfirmed] = useState(false);
  const [existingMode, setExistingMode] = useState(false);
  const [existingExpense, setExistingExpense] = useState("");
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [goalReminder, setGoalReminder] = useState<number | null>(goal?.reminder_days ?? null);
  const selectedBalance = data.balances.find(b => b.bank_id === bankId);
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);
  const history = modal.mode === "goal-history" || modal.mode === "payment-history";
  const edit = modal.mode === "goal-edit" || modal.mode === "payment-edit";
  const title = modal.mode === "goal-use" ? "Use savings for a purchase" : modal.mode === "goal-edit" ? goal ? "Edit savings goal" : "Create savings goal" : modal.mode === "payment-edit" ? payment ? "Edit payment reminder" : "Create payment reminder" : modal.mode === "allocation" ? modal.withdraw ? "Withdraw savings" : "Add savings" : modal.mode === "goal-cancel" ? "Cancel savings goal" : modal.mode === "pay" ? "Confirm payment record" : modal.mode === "payment-status" ? `${modal.status === "ACTIVE" ? "Resume" : modal.status === "PAUSED" ? "Pause" : "Cancel"} payment schedule` : "History";
  const descriptionText = modal.mode === "goal-use" ? "Record a purchase you already made. One expense is recorded and the matching reserved savings are used. This does not send a payment." : modal.mode === "pay" ? "Confirm a payment you made outside this app. This records an expense; it does not initiate a financial payment." : modal.mode === "allocation" ? modal.withdraw ? "Release reserved savings back to the available balance. This is not income." : "Reserve existing wallet money without recording an expense." : modal.mode === "goal-cancel" ? `Cancelling releases ${formatMoney(goal!.saved_amount)} and preserves every contribution and withdrawal.` : modal.mode === "payment-status" ? "Existing due/overdue payments and paid history are preserved. Resume chooses a new recurrence anchor; paused periods do not generate new obligations." : history ? "All records are private to your account. Times use Asia/Kolkata." : "Linked wallets cannot be changed after creation. Amounts are in INR.";
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || pending) return;
    let input: PlanningMutation;
    if (modal.mode === "goal-edit") input = { kind: "goal-save", id: goal?.id ?? requestId, bankId, name, description, amount, date, initial, version: goal?.updated_at, ...(data.savingsFeatures ? { reminder: goalReminder } : {}) };
    else if (modal.mode === "payment-edit") input = { kind: "payment-save", id: payment?.id ?? requestId, bankId, name, description, amount, date, frequency, reminder, version: payment?.updated_at };
    else if (modal.mode === "allocation") input = { kind: "goal-allocation", id: modal.goal.id, requestId, amount, withdraw: modal.withdraw };
    else if (modal.mode === "goal-use") input = { kind: "goal-use", id: modal.goal.id, requestId, amount, date, activity: name, confirmed };
    else if (modal.mode === "goal-cancel") input = { kind: "goal-cancel", id: modal.goal.id, version: modal.goal.updated_at, confirmed };
    else if (modal.mode === "payment-status") input = { kind: "payment-status", id: modal.payment.id, version: modal.payment.updated_at, status: modal.status, confirmed, resumeDate: date };
    else if (modal.mode === "pay") {
      if (existingMode && !existingExpense) { setError("Find and select a matching expense first."); return; }
      input = { kind: "payment-pay", id: modal.occurrence.id, requestId, amount, date, confirmed, existingExpense: existingMode ? existingExpense : undefined };
    } else return;
    const invalid = validatePlanning(input);
    if (invalid) { setError(invalid); return; }
    setError(""); inFlight.current = true;
    startTransition(async () => {
      try { const r = await mutatePlanning(input); if (r.ok) onSaved(r.message); else setError(r.message); }
      catch { setError("Connection interrupted. Retry this same submission or refresh to check whether it was saved."); }
      finally { inFlight.current = false; }
    });
  }
  const historyRows = modal.mode === "goal-history" ? data.allocations.filter(a => a.goal_id === modal.goal.id).map(a => ({ id: a.id, title: a.kind === "PURCHASE" ? "Used for purchase" : a.kind, date: new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(new Date(a.created_at)), amount: a.amount })) : modal.mode === "payment-history" ? data.occurrences.filter(o => o.payment_id === modal.payment.id).map(o => ({ id: o.id, title: o.status, date: `Due ${formatDate(o.due_date)}${o.paid_date ? ` · Paid ${formatDate(o.paid_date)}` : ""}`, amount: o.paid_amount ?? o.amount })) : [];
  const pages = Math.max(1, Math.ceil(historyRows.length / 10));
  return <FinanceDialog title={title} description={descriptionText} busy={pending} onClose={onClose}>
    {history ? <><ul className="max-h-[50dvh] divide-y divide-white/10 overflow-y-auto">{historyRows.slice((page - 1) * 10, page * 10).map(row => <li key={row.id} className="flex flex-wrap justify-between gap-2 py-3 text-xs"><div><p className="text-zinc-300">{row.title}</p><p className="mt-1 text-[10px] text-zinc-500">{row.date}</p></div><span className="font-mono">{formatMoney(row.amount)}</span></li>)}{!historyRows.length && <li className="py-6 text-xs text-zinc-400">No history yet.</li>}</ul><div className="mt-4 flex items-center justify-between gap-2 text-xs"><button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>{page} / {pages}</span><button className="btn-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div></> : <form onSubmit={submit} noValidate className="space-y-4">
      {error && <p role="alert" className="notice-error">{error}</p>}
      {edit && <><TextField id="planning-name" label={modal.mode === "goal-edit" ? "Goal name" : "Payment name"} value={name} onChange={e => setName(e.target.value)} maxLength={100} autoFocus disabled={pending} />
        <Select label="Linked private wallet" id="planning-bank"><select id="planning-bank" value={bankId} disabled={pending || Boolean(goal || payment)} onChange={e => setBank(e.target.value)}>{data.balances.map(b => <option key={b.bank_id} value={b.bank_id}>{b.name} · Available {formatMoney(b.available)}</option>)}</select></Select>
      </>}
      {(modal.mode === "allocation" || modal.mode === "goal-edit") && selectedBalance && <p className="notice-info">{modal.mode === "allocation" && modal.withdraw ? `Reserved for this goal: ${formatMoney(goal!.saved_amount)}` : `Available in ${selectedBalance.name}: ${formatMoney(selectedBalance.available)}`}</p>}
      {modal.mode === "goal-use" && <><p className="notice-info">Reserved for this goal: {formatMoney(goal!.saved_amount)}</p><TextField id="planning-purchase" label="Purchase / activity" value={name} onChange={e => setName(e.target.value)} maxLength={200} disabled={pending} autoFocus /></>}
      {(edit || modal.mode === "allocation" || modal.mode === "pay" || modal.mode === "goal-use") && <TextField id="planning-amount" label={modal.mode === "goal-edit" ? "Target amount (INR)" : modal.mode === "goal-use" ? "Purchase amount (INR)" : modal.mode === "pay" ? "Actual payment amount (INR)" : "Amount (INR)"} value={amount} onChange={e => { setAmount(e.target.value); setExistingExpense(""); setExpenses(null); }} inputMode="decimal" maxLength={20} disabled={pending} hint="Exact INR, up to two decimal places. No commas." />}
      {(edit || modal.mode === "pay" || modal.mode === "goal-use" || (modal.mode === "payment-status" && modal.status === "ACTIVE")) && <TextField id="planning-date" label={modal.mode === "goal-edit" ? "Target completion date" : modal.mode === "payment-edit" ? "First / next payment date" : modal.mode === "goal-use" ? "Purchase date" : modal.mode === "pay" ? "Actual payment date" : "Resume from"} type="date" min={modal.mode === "payment-status" ? indianToday() : "1900-01-01"} max={modal.mode === "pay" || modal.mode === "goal-use" ? indianToday() : "9999-12-31"} value={date} onChange={e => { setDate(e.target.value); setExistingExpense(""); setExpenses(null); }} disabled={pending} />}
      {modal.mode === "goal-edit" && !goal && <TextField id="planning-initial" label="Initial savings (optional, INR)" value={initial} onChange={e => setInitial(e.target.value)} inputMode="decimal" maxLength={20} disabled={pending} hint="Reserved from the selected wallet's available balance." />}
      {modal.mode === "goal-edit" && data.savingsFeatures && <Select label="Deadline reminder (in app)" id="goal-reminder"><select id="goal-reminder" value={goalReminder ?? "none"} onChange={e => setGoalReminder(e.target.value === "none" ? null : Number(e.target.value))} disabled={pending}><option value="none">No reminder</option>{[0,1,3,7].map(n => <option key={n} value={n}>{n ? `${n} day(s) before` : "On the target date"}</option>)}</select></Select>}
      {modal.mode === "payment-edit" && <><Select label="Payment frequency" id="planning-frequency"><select id="planning-frequency" value={frequency} onChange={e => setFrequency(e.target.value as Frequency)} disabled={pending}>{['WEEKLY','MONTHLY','QUARTERLY','YEARLY'].map(f => <option key={f}>{f}</option>)}</select></Select><Select label="Remind me" id="planning-reminder"><select id="planning-reminder" value={reminder} onChange={e => setReminder(Number(e.target.value))} disabled={pending}>{[0,1,3,7].map(n => <option key={n} value={n}>{n ? `${n} day(s) before` : "On the due date"}</option>)}</select></Select>{payment && <p className="text-[11px] leading-relaxed text-zinc-500">Due and overdue occurrences keep their original amounts and dates. Changing the next date or frequency replaces future projections. Amount edits apply to newly generated occurrences.</p>}</>}
      {edit && <label htmlFor="planning-description" className="block text-xs text-zinc-400">Description (optional)<textarea id="planning-description" value={description} onChange={e => setDescription(e.target.value)} maxLength={1000} rows={3} disabled={pending} className="mt-2 block w-full rounded-xl border border-white/10 bg-black/30 p-3 text-base text-zinc-200 sm:text-sm" /></label>}
      {modal.mode === "pay" && <><label className="flex items-start gap-3 text-xs leading-relaxed text-zinc-300"><input type="checkbox" checked={existingMode} disabled={pending} onChange={e => { setExistingMode(e.target.checked); setExistingExpense(""); setConfirmed(false); }} className="mt-1 h-4 w-4 shrink-0 accent-emerald-500" />Link an expense already recorded in this wallet instead of creating another expense.</label>
        {existingMode && <div className="space-y-3 rounded-xl border border-white/10 p-3"><button type="button" className="btn-secondary w-full text-xs" disabled={pending} onClick={() => startTransition(async () => { try { const r = await findMatchingExpenses(modal.occurrence.bank_id, amount, date); setExpenses(r.expenses); setError(r.message ?? ""); } catch { setError("Matching expenses could not be loaded. Retry."); } })}>Find matching expenses</button>{expenses && (expenses.length ? <Select label="Matching expense" id="planning-expense"><select id="planning-expense" value={existingExpense} disabled={pending} onChange={e => setExistingExpense(e.target.value)}><option value="">Select an expense</option>{expenses.map(e => <option key={e.transaction_id} value={e.transaction_id}>{e.activity} · {formatMoney(e.amount)} · {formatDate(e.transaction_date)}</option>)}</select></Select> : <p className="text-xs text-zinc-400">No matching expense found. The bank, amount and payment date must match.</p>)}</div>}
      </>}
      {(modal.mode === "goal-use" || modal.mode === "pay" || modal.mode === "goal-cancel" || modal.mode === "payment-status") && <label className="flex items-start gap-3 rounded-xl border border-white/10 p-3 text-xs leading-relaxed text-zinc-300"><input type="checkbox" checked={confirmed} disabled={pending} onChange={e => setConfirmed(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-emerald-500" />{modal.mode === "goal-use" ? "I confirm I made this purchase. Record one expense and use the reserved savings above." : modal.mode === "pay" ? existingMode ? "I confirm this existing expense is the payment for this occurrence. No new expense will be created." : "I confirm I made this payment. Record one expense for the amount and date above." : "I confirm this change and understand that existing history will be retained."}</label>}
      <div className="flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row"><button type="button" className="btn-secondary sm:w-28" disabled={pending} onClick={onClose}>Close</button><div className="flex-1"><SubmitButton loading={pending} loadingText="Saving...">{modal.mode === "goal-use" ? "Record purchase" : modal.mode === "pay" ? existingMode ? "Link expense" : "Record payment" : "Save changes"}</SubmitButton></div></div>
    </form>}
  </FinanceDialog>;
}
function Select({ label, id, children }: { label: string; id: string; children: ReactNode }) { return <div className="planning-select"><label htmlFor={id} className="mb-2 block text-xs text-zinc-400">{label}</label>{children}</div>; }
