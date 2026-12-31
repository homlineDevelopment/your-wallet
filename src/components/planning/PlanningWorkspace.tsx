"use client";

import { preloadOnIntent } from "@/lib/preload";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Plus, Target, CalendarClock, History, Pencil, Pause, Play, X, Check } from "lucide-react";
import { formatDate, formatMoney, indianToday } from "@/lib/finance/money";
import { goalProgress, occurrenceStatus, paymentTotals } from "@/lib/planning/calculations";
import type { PlanningData } from "@/lib/planning/types";
import { usePlanning } from "./PlanningProvider";
import type { PlanningModal } from "./PlanningDialog";
const PlanningDialog = dynamic(() => import("./PlanningDialog"), {
  loading: () => <p role="status" className="notice-info">Opening planning form…</p>,
});

const dialogIntent = preloadOnIntent(() => import("./PlanningDialog"));

export default function PlanningWorkspace({ module, data }: { module: "goals" | "payments"; data: PlanningData }) {
  const { hydrate } = usePlanning();
  useEffect(() => { hydrate({ status: "ready", data }); }, [hydrate, data]);
  const params = useSearchParams();
  const [modal, setModal] = useState<PlanningModal | null>(null);
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [requestedPage, setPage] = useState(() => Math.floor(Math.max(0, data.occurrences.findIndex(p => p.id === params.get("occurrence"))) / 10) + 1);
  const today = indianToday();
  const totals = useMemo(() => paymentTotals(data.occurrences, today), [data.occurrences, today]);
  const occurrences = useMemo(() => filter === "ALL" ? data.occurrences
    : data.occurrences.filter(p => occurrenceStatus(p, today) === filter), [data.occurrences, filter, today]);
  const pages = Math.max(1, Math.ceil(occurrences.length / 10)), page = Math.min(requestedPage, pages);
  const names = useMemo(() => new Map(data.balances.map(b => [b.bank_id, b.name])), [data.balances]);
  const schedules = useMemo(() => new Map(data.payments.map(p => [p.id, p])), [data.payments]);
  const bankName = (id: string) => names.get(id) ?? "Archived wallet";
  function open(value: PlanningModal) { setMessage(""); setModal(value); }
  const goalModule = module === "goals";
  return <>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><p className="mb-2 text-[10px] uppercase tracking-[0.18em] text-emerald-300">Wallet planning</p><h1 className="text-3xl font-semibold">{goalModule ? "Savings Goals" : "Payment Reminders"}</h1>
        <p className="mt-3 max-w-xl text-xs leading-relaxed text-zinc-400">{goalModule ? "Set a target and reserve money from your wallets." : "Track due dates and record payments when you make them."}</p></div>
      <button type="button" className="btn-primary" disabled={!data.balances.length} {...dialogIntent} onClick={() => open(goalModule ? { mode: "goal-edit" } : { mode: "payment-edit" })}><Plus size={15} />{goalModule ? "Create goal" : "Add reminder"}</button>
    </div>
    {message && <p role="status" className="notice-info mb-5"><Check size={15} />{message}</p>}
    {!data.balances.length && <p className="notice-info mb-5">Create an active wallet to add new plans. <Link href="/dashboard" className="underline">My Wallets</Link></p>}
    {goalModule ? <>
      {!data.goals.length ? <Empty icon="goal" title="Give your savings a purpose" text="Create a goal for a purchase, an emergency fund or a future plan." /> : <div data-ui="goal-grid" className="grid items-start gap-4 sm:grid-cols-2">{data.goals.map(g => {
        const progress = goalProgress(g, today);
        return <article id={`goal-${g.id}`} key={g.id} data-ui="goal-card" className="scroll-mt-6 min-w-0 rounded-2xl border border-white/10 p-5">
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] text-zinc-500">{bankName(g.bank_id)}</p><h2 className="mt-1 break-words text-lg font-semibold">{g.name}</h2></div>{(progress.overdue || g.status !== "ACTIVE") && <span className={`shrink-0 text-[10px] font-semibold ${progress.overdue ? "text-rose-300" : g.status === "COMPLETED" ? "text-emerald-300" : "text-zinc-400"}`}>{progress.overdue ? "Overdue" : g.status === "COMPLETED" ? "Target reached" : g.status === "USED" ? "Used" : "Cancelled"}</span>}</div>
          {g.description && <p className="mt-3 whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-400">{g.description}</p>}
          {g.status === "COMPLETED" && <p className="mt-3 text-sm text-emerald-300">Target reached. {data.savingsFeatures ? "Your savings are ready to use." : "Your money stays reserved until you use or withdraw it."}</p>}
          {g.status === "USED" && <p className="mt-3 text-sm text-zinc-400">Your savings were used to record a purchase. View history for the record.</p>}
          {g.status !== "USED" && <><p data-ui="goal-amount"><strong>{formatMoney(g.saved_amount)}</strong><span>saved of {formatMoney(g.target_amount)}</span></p>
          <div role="progressbar" aria-label={`${g.name} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, progress.percent)} className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, progress.percent)}%` }} /></div>
          <p data-ui="goal-deadline">Target date <span>{formatDate(g.target_date)}</span></p></>}
          <div data-ui="goal-actions" className="mt-5 flex flex-wrap gap-2 border-t border-white/10 pt-4">
            {g.status !== "CANCELLED" && g.status !== "USED" && <>{data.savingsFeatures && g.saved_amount !== "0.00" && <button className="btn-primary" {...dialogIntent} onClick={() => open({ mode: "goal-use", goal: g })}>Use savings</button>}<button className="btn-secondary min-h-10 px-3 text-xs" {...dialogIntent} onClick={() => open({ mode: "allocation", goal: g, withdraw: false })}>Add savings</button><button disabled={g.saved_amount === "0.00"} className="btn-secondary min-h-10 px-3 text-xs" {...dialogIntent} onClick={() => open({ mode: "allocation", goal: g, withdraw: true })}>Withdraw</button><button aria-label={`Edit ${g.name}`} className="btn-secondary min-h-10 px-3" {...dialogIntent} onClick={() => open({ mode: "goal-edit", goal: g })}><Pencil size={14} /></button><button aria-label={`Cancel ${g.name}`} className="btn-secondary min-h-10 px-3 text-rose-300" {...dialogIntent} onClick={() => open({ mode: "goal-cancel", goal: g })}><X size={14} /></button></>}
            <button aria-label={`History for ${g.name}`} title="View savings history" className="btn-secondary min-h-10 px-3" {...dialogIntent} onClick={() => open({ mode: "goal-history", goal: g })}><History size={16} /></button>
          </div>
        </article>;
      })}</div>}
      <p className="mt-5 text-[11px] leading-relaxed text-zinc-500">Saved funds stay reserved until you withdraw them or cancel the goal.</p>
    </> : <>
      <div className="mb-6 grid gap-3 sm:grid-cols-3">{[{ label: "Upcoming unpaid", value: totals.upcoming }, { label: "Due today", value: totals.due }, { label: "Overdue", value: totals.overdue }].map(v => <div key={v.label} className="min-w-0 rounded-2xl border border-white/10 p-5"><p className="text-[10px] uppercase text-zinc-400">{v.label}</p><p className={`mt-3 overflow-x-auto whitespace-nowrap font-mono text-xl ${v.label === "Overdue" ? "text-rose-300" : "text-zinc-200"}`}>{formatMoney(v.value)}</p></div>)}</div>
      {!data.payments.length ? <Empty icon="payment" title="Never lose track of a due date" text="Add rent, subscriptions, insurance or other recurring payment reminders." /> : <>
        <h2 className="mb-3 text-sm font-semibold">Your schedules</h2><div className="grid gap-3 sm:grid-cols-2">{data.payments.map(p => <article key={p.id} className="min-w-0 rounded-2xl border border-white/10 p-5">
          <div className="flex items-start justify-between gap-2"><h3 className="break-words text-sm font-semibold">{p.name}</h3><span className="text-[10px] text-zinc-400">{p.status}</span></div>
          <p className="mt-2 text-[11px] text-zinc-400">{bankName(p.bank_id)} · {p.frequency.toLowerCase()} · {formatMoney(p.amount)}</p>
          <p className="mt-2 text-[11px] text-zinc-500">Next scheduled: {p.next_date ? formatDate(p.next_date) : "Schedule ended"} · Reminder: {p.reminder_days ? `${p.reminder_days} day(s) before` : "On due date"}</p>
          {p.description && <p className="mt-3 whitespace-pre-wrap break-words text-xs text-zinc-400">{p.description}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {p.status !== "CANCELLED" && <><button className="btn-secondary min-h-10 px-3 text-xs" {...dialogIntent} onClick={() => open({ mode: "payment-edit", payment: p })}><Pencil size={13} />Edit</button><button className="btn-secondary min-h-10 px-3 text-xs" {...dialogIntent} onClick={() => open({ mode: "payment-status", payment: p, status: p.status === "ACTIVE" ? "PAUSED" : "ACTIVE" })}>{p.status === "ACTIVE" ? <Pause size={13} /> : <Play size={13} />}{p.status === "ACTIVE" ? "Pause" : "Resume"}</button><button className="btn-secondary min-h-10 px-3 text-xs text-rose-300" {...dialogIntent} onClick={() => open({ mode: "payment-status", payment: p, status: "CANCELLED" })}>Cancel</button></>}
            <button className="btn-secondary min-h-10 px-3 text-xs" {...dialogIntent} onClick={() => open({ mode: "payment-history", payment: p })}><History size={13} />History</button>
          </div>
        </article>)}</div>
        <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-3"><h2 className="text-sm font-semibold">Payment occurrences</h2><label className="text-xs text-zinc-400">Show <select value={filter} onChange={e => { setFilter(e.target.value); setPage(1); }} className="ml-2 min-h-10 rounded-lg border border-white/10 bg-zinc-900 px-3">{['ALL','UPCOMING','DUE TODAY','OVERDUE','PAID','CANCELLED'].map(v => <option key={v}>{v}</option>)}</select></label></div>
        <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10">{!occurrences.length ? <p className="p-6 text-xs text-zinc-400">No payments in this view.</p> : occurrences.slice((page - 1) * 10, page * 10).map(o => {
          const payment = schedules.get(o.payment_id)!;
          const state = occurrenceStatus(o, today);
          return <article id={`occurrence-${o.id}`} key={o.id} className="flex scroll-mt-6 flex-wrap items-center justify-between gap-3 p-4 sm:p-5"><div className="min-w-0"><h3 className="break-words text-sm font-semibold">{payment.name}</h3><p className="mt-1 text-[11px] text-zinc-400">Due {formatDate(o.due_date)} · {bankName(o.bank_id)}</p><p className={`mt-2 text-[10px] font-semibold ${state === "OVERDUE" ? "text-rose-300" : state === "PAID" ? "text-emerald-300" : "text-zinc-400"}`}>{state}{o.paid_date ? ` · Paid ${formatDate(o.paid_date)}` : ""}</p></div>
            <div className="flex flex-wrap items-center gap-3"><span className="font-mono text-sm">{formatMoney(o.paid_amount ?? o.amount)}</span>{o.status === "PENDING" && <button className="btn-secondary text-xs" {...dialogIntent} onClick={() => open({ mode: "pay", occurrence: o, payment })}>Mark as Paid</button>}</div>
          </article>;
        })}</div><div className="mt-4 flex items-center justify-between text-xs text-zinc-500"><span>Page {page} of {pages}</span><div className="flex gap-2"><button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button className="btn-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div></div>
      </>}
      <p className="mt-5 text-[11px] leading-relaxed text-zinc-500">Pausing stops new occurrences; existing unpaid dates remain. Cancelling removes future projections while preserving due/overdue obligations and paid history. This app records payments you make elsewhere.</p>
    </>}
    {modal && <PlanningDialog modal={modal} data={data} onClose={() => setModal(null)} onSaved={text => { setModal(null); setMessage(text); }} />}
  </>;
}
function Empty({ icon, title, text }: { icon: "goal" | "payment"; title: string; text: string }) { return <section className="rounded-2xl border border-dashed border-white/15 p-8 text-center sm:py-16">{icon === "goal" ? <Target className="mx-auto text-emerald-400" size={28} /> : <CalendarClock className="mx-auto text-emerald-400" size={28} />}<h2 className="mt-4 text-base font-semibold">{title}</h2><p className="mx-auto mt-3 max-w-md text-xs leading-relaxed text-zinc-400">{text}</p></section>; }
