import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Inbox, Pencil, Trash2 } from "lucide-react";
import { formatDate, formatMoney } from "@/lib/finance/money";
import type { BankSnapshot, TransactionRecord } from "@/lib/finance/types";

export default function TransactionHistory({ bankId, snapshot, disabled, onEdit, onDelete }: {
  bankId: string; snapshot: BankSnapshot; disabled: boolean;
  onEdit: (record: TransactionRecord) => void; onDelete: (record: TransactionRecord) => void;
}) {
  const { transactions, count, page, pages, pageSize } = snapshot;
  const pageHref = (next: number) => `/dashboard?bank=${bankId}&page=${next}`;
  return <section className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/60 backdrop-blur-md" aria-labelledby="transaction-history-title">
    <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-5"><h2 id="transaction-history-title" className="text-xs font-semibold uppercase tracking-wider text-zinc-300">Transaction History</h2><span className="whitespace-nowrap font-mono text-[11px] text-zinc-500">{count} {count === 1 ? "record" : "records"}</span></div>
    {count === 0 ? <div className="px-5 py-12 text-center"><Inbox size={24} strokeWidth={1.5} className="mx-auto mb-4 text-zinc-500" /><p className="text-sm text-zinc-300">No transactions recorded yet</p><p className="mt-2 text-xs text-zinc-500">Add money or an expense to start your record.</p></div>
      : <ul className="divide-y divide-white/5">{transactions.map(row => {
        const income = row.transaction_type === "Income";
        return <li key={row.transaction_id} className="flex flex-wrap items-center gap-x-2 gap-y-2 px-3.5 py-3 transition hover:bg-white/[0.02] sm:flex-nowrap sm:gap-3 sm:px-5">
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl border ${income ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400" : "border-rose-500/20 bg-rose-500/10 text-rose-400"}`}>{income ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}</span>
          <div className="min-w-0 flex-1 basis-[calc(100%-3rem)] sm:basis-auto"><p className="break-words text-xs font-medium sm:text-sm">{row.activity}</p><p className="mt-1 flex items-center gap-1.5 text-[10px] text-zinc-500"><CalendarDays size={11} />{formatDate(row.transaction_date)}<span className="text-zinc-700">·</span>{row.transaction_type}</p></div>
          <div className="ml-10 flex min-w-0 flex-1 items-center justify-end gap-1 sm:ml-0 sm:flex-none">
            <span className={`mr-auto overflow-x-auto whitespace-nowrap font-mono text-xs font-semibold tabular-nums sm:mr-2 sm:max-w-64 sm:text-sm ${income ? "text-emerald-400" : "text-zinc-200"}`}>{income ? "+" : "−"} {formatMoney(row.amount)}</span>
            <button type="button" disabled={disabled} onClick={() => onEdit(row)} aria-label={`Edit ${row.activity}`} title="Edit transaction" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-zinc-500 transition hover:bg-cyan-500/10 hover:text-cyan-400 disabled:opacity-40"><Pencil size={14} /></button>
            <button type="button" disabled={disabled} onClick={() => onDelete(row)} aria-label={`Delete ${row.activity}`} title="Delete transaction" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-400 disabled:opacity-40"><Trash2 size={14} /></button>
          </div>
        </li>;
      })}</ul>}
    {count > 0 && <nav aria-label="Transaction history pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 py-3 font-mono text-[11px] text-zinc-500 sm:px-5">
      <span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, count)} of {count}</span>
      <div className="flex items-center gap-3"><span>Page {page} of {pages}</span><div className="flex gap-1">
        {page > 1 ? <PageLink href={pageHref(page - 1)} label="Previous transactions page" local={Boolean(snapshot.cachedTransactions)}><ChevronLeft size={15} /></PageLink> : <button type="button" disabled aria-label="Previous transactions page" className="btn-secondary min-h-9 px-2"><ChevronLeft size={15} /></button>}
        {page < pages ? <PageLink href={pageHref(page + 1)} label="Next transactions page" local={Boolean(snapshot.cachedTransactions)}><ChevronRight size={15} /></PageLink> : <button type="button" disabled aria-label="Next transactions page" className="btn-secondary min-h-9 px-2"><ChevronRight size={15} /></button>}
      </div></div>
    </nav>}
  </section>;
}
function PageLink({ href, label, local, children }: { href: string; label: string; local: boolean; children: ReactNode }) {
  if (!local) return <Link href={href} aria-label={label} scroll={false} className="btn-secondary min-h-9 px-2">{children}</Link>;
  return <a href={href} aria-label={label} className="btn-secondary min-h-9 px-2" onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.history.pushState(null, "", href);
  }}>{children}</a>;
}
