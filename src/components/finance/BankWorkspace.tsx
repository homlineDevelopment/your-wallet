"use client";

import { preloadOnIntent } from "@/lib/preload";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { ArrowLeft, Check, Wallet, Loader2, Minus, Plus, RefreshCw } from "lucide-react";
import type { BankRecord } from "@/components/banks/MyBanks";
import BankHeader from "@/components/banks/BankHeader";
import type { BankSnapshot, TransactionRecord, TransactionType } from "@/lib/finance/types";
import FinancialCards from "./FinancialCards";
import { usePlanning } from "@/components/planning/PlanningProvider";
import { selectSnapshotPage } from "@/lib/finance/pagination";
const dialogLoading = () => <p role="status" className="notice-info">Opening transaction form…</p>;
const TransactionDialog = dynamic(() => import("./TransactionDialog"), { loading: dialogLoading });
const DeleteTransactionDialog = dynamic(() => import("./DeleteTransactionDialog"), { loading: dialogLoading });
import TransactionHistory from "./TransactionHistory";
const FinancialSummary = dynamic(() => import("./FinancialSummary"), {
  loading: () => <p role="status" className="text-sm text-zinc-400">Loading summary...</p>,
});

type Modal = { mode: "add"; type: TransactionType } | { mode: "edit" | "delete"; transaction: TransactionRecord };
const formIntent = preloadOnIntent(() => import("./TransactionDialog"));
const summaryIntent = preloadOnIntent(() => import("./FinancialSummary"));

export default function BankWorkspace({ bank, username, snapshot: serverSnapshot, today }: {
  bank: BankRecord; username: string; snapshot: BankSnapshot | null; today: string;
}) {
  const router = useRouter();
  const { overview, invalidate, refresh: refreshPlanning } = usePlanning();
  const bankKnown = overview?.status !== "ready" || overview.data.balances.some(b => b.bank_id === bank.id);
  useEffect(() => { void refreshPlanning(!bankKnown); }, [bank.id, bankKnown, refreshPlanning]);
  const searchParams = useSearchParams();
  const snapshot = selectSnapshotPage(serverSnapshot, searchParams.get("page"));
  const tab = searchParams.get("tab") === "summary" ? "summary" : "transactions";
  const [modal, setModal] = useState<Modal | null>(null);
  const [notice, setNotice] = useState("");
  const [refreshing, startRefresh] = useTransition();
  // Mutations already refresh this page through revalidatePath in the action.
  function refreshed(message: string) { invalidate(); setModal(null); setNotice(message); }
  function refreshWallet() { startRefresh(() => router.refresh()); void refreshPlanning(true); }
  function open(value: Modal) { setNotice(""); setModal(value); }
  const tabHref = (value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("bank", bank.id);
    params.set("tab", value);
    return `/dashboard?${params.toString()}`;
  };
  return <div className="flex min-h-dvh flex-col">
    <BankHeader username={username} />
    <main id="dashboard-content" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-9" aria-busy={refreshing}>
      <Link href="/dashboard" className="mb-5 inline-flex min-h-10 items-center gap-1.5 text-xs text-zinc-400 hover:text-foreground"><ArrowLeft size={14} />My Wallets</Link>
      <div data-ui="wallet-heading" data-enter className="mb-6 flex items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-3"><span className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-zinc-900/60 text-zinc-400"><Wallet size={18} /></span><div className="min-w-0"><p className="text-[10px] uppercase tracking-[0.18em] text-zinc-500">Private wallet · INR</p><h1 className="mt-1 break-words text-2xl font-semibold tracking-tight">{bank.name}</h1></div></div><button type="button" onClick={refreshWallet} disabled={refreshing} aria-label="Refresh wallet records" title="Refresh wallet records" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 text-zinc-500 hover:bg-white/5 hover:text-zinc-200 disabled:opacity-50"><RefreshCw size={15} className={refreshing ? "animate-spin" : ""} /></button></div>
      <nav aria-label="Wallet views" className="mb-6 flex gap-1 border-b border-white/10">{(["transactions", "summary"] as const).map(value => <a key={value} href={tabHref(value)} {...(value === "summary" ? summaryIntent : {})} onClick={event => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        window.history.pushState(null, "", tabHref(value));
      }} aria-current={tab === value ? "page" : undefined} className={`inline-flex min-h-11 items-center border-b-2 px-4 text-xs font-medium transition ${tab === value ? "border-zinc-200 text-foreground" : "border-transparent text-zinc-500 hover:text-zinc-300"}`}>{value === "transactions" ? "Transactions" : "Summary"}</a>)}</nav>
      {notice && <p role="status" className="notice-info mb-5"><Check size={15} className="shrink-0 text-emerald-400" />{notice}{refreshing && <Loader2 size={13} className="ml-auto shrink-0 animate-spin" />}</p>}
      {!snapshot ? <div role="alert" className="rounded-2xl border border-rose-500/20 bg-zinc-900/40 p-8 text-center"><p className="text-sm text-zinc-300">Your financial records could not be loaded.</p><p className="mt-2 text-xs text-zinc-500">Totals are unavailable until all records can be read.</p><button type="button" disabled={refreshing} onClick={refreshWallet} className="btn-secondary mt-5">Try again</button></div> : <div className="space-y-6">
        <FinancialCards report={snapshot.report} bankId={bank.id} />
        {tab === "transactions" ? <>
          <div data-ui="transaction-actions" className="grid grid-cols-2 gap-2.5 sm:flex sm:gap-3"><button type="button" disabled={refreshing} {...formIntent} onClick={() => open({ mode: "add", type: "Income" })} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"><Plus size={16} />Add Money</button><button type="button" disabled={refreshing} {...formIntent} onClick={() => open({ mode: "add", type: "Expense" })} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25 disabled:opacity-50"><Minus size={16} />Add Expense</button></div>
          <TransactionHistory bankId={bank.id} snapshot={snapshot} disabled={refreshing} onEdit={transaction => open({ mode: "edit", transaction })} onDelete={transaction => open({ mode: "delete", transaction })} />
        </> : <FinancialSummary report={snapshot.report} today={today} />}
      </div>}
    </main>
    <footer className="mx-auto flex w-full max-w-5xl flex-wrap justify-between gap-2 px-4 py-5 text-[10px] text-zinc-600 sm:px-6"><span>Pockwall</span><span>Recorded cash flow · INR · Asia/Kolkata</span></footer>
    {modal?.mode === "delete" ? <DeleteTransactionDialog bankId={bank.id} transaction={modal.transaction} onClose={() => setModal(null)} onDeleted={() => refreshed("Transaction deleted.")} />
      : modal && <TransactionDialog bankId={bank.id} type={modal.mode === "add" ? modal.type : modal.transaction.transaction_type} transaction={modal.mode === "edit" ? modal.transaction : undefined} today={today} onClose={() => setModal(null)} onSaved={() => refreshed(modal.mode === "edit" ? "Transaction updated." : "Transaction saved.")} />}
  </div>;
}
