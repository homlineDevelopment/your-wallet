"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, TrendingUp } from "lucide-react";
import { formatMoney, monthLabel } from "@/lib/finance/money";
import type { FinancialReport } from "@/lib/finance/types";
import BalanceChart from "./BalanceChart";

export default function FinancialSummary({ report, today }: { report: FinancialReport; today: string }) {
  const [requestedPage, setPage] = useState(1);
  const rows = report.months.toReversed();
  const pages = Math.max(1, Math.ceil(rows.length / 6)), page = Math.min(requestedPage, pages);
  return <div className="space-y-6">
    <div className="flex items-start justify-between gap-3"><div><h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">Financial Summary</h2><p className="mt-1 text-[11px] text-zinc-500">Recorded earnings, monthly cash flow and balance history</p></div>{report.age && <span className="whitespace-nowrap rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-zinc-300">EST. AGE {report.age.current}</span>}</div>
    <BalanceChart months={report.months} today={today} />
    <section aria-labelledby="monthly-summary-title" className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/60 backdrop-blur-md">
      <h2 id="monthly-summary-title" className="border-b border-white/10 px-4 py-4 text-xs font-semibold uppercase tracking-wider text-zinc-300 sm:px-5">Monthly Breakdown</h2>
      {!rows.length ? <p className="px-5 py-10 text-center text-xs text-zinc-500">Your monthly summary will appear after the first transaction.</p> : <>
        <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-xs"><caption className="sr-only">Monthly income, expenses, net cash flow and closing wallet balance in INR. Calendar months use Asia/Kolkata.</caption>
          <thead className="border-b border-white/5 bg-white/[0.02] text-[10px] uppercase tracking-wider text-zinc-500"><tr>{["Month", "Income", "Expenses", "Net", "Closing balance"].map((label, i) => <th key={label} scope="col" className={`px-4 py-3 font-medium ${i ? "text-right" : "text-left"}`}>{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-white/5">{rows.slice((page - 1) * 6, page * 6).map(row => <tr key={row.month} className="hover:bg-white/[0.02]"><th scope="row" className="whitespace-nowrap px-4 py-3.5 font-medium text-zinc-300">{monthLabel(row.month)}</th><td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-emerald-400">{formatMoney(row.income)}</td><td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-rose-400">{formatMoney(row.expenses)}</td><td className={`whitespace-nowrap px-4 py-3.5 text-right font-mono ${row.net.startsWith("-") ? "text-rose-400" : "text-zinc-200"}`}>{formatMoney(row.net)}</td><td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-zinc-300">{formatMoney(row.close)}</td></tr>)}</tbody>
        </table></div>
        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3 text-[11px] text-zinc-500"><span>Page {page} of {pages} · Calendar months</span><div className="flex gap-1"><button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous summary page" className="btn-secondary min-h-9 px-2"><ChevronLeft size={14} /></button><button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next summary page" className="btn-secondary min-h-9 px-2"><ChevronRight size={14} /></button></div></div>
      </>}
    </section>
    {report.age && <section aria-labelledby="age-earnings-title" className="rounded-2xl border border-white/10 bg-zinc-900/60 p-4 backdrop-blur-md sm:p-5">
      <h2 id="age-earnings-title" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300"><TrendingUp size={15} className="text-cyan-400" />Estimated Age-based Earnings</h2>
      <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">Income grouped by estimated age on the transaction date. The age reference date is used as an assumed birthday; these are estimates, not your actual date of birth or earnings before you started recording.</p>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-2 border-b border-white/5 pb-4"><span className="text-xs text-zinc-400">Recorded income at estimated age {report.age.current}</span><span className="font-mono text-lg font-semibold text-cyan-400">{formatMoney(report.age.currentIncome)}</span></div>
      {report.age.groups.length ? <ul className="mt-5 max-h-96 space-y-5 overflow-y-auto">{report.age.groups.map(group => <li key={group.age ?? "unknown"}><div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs"><span className="text-zinc-400">{group.age === null ? "Before estimated birth date · Age unavailable" : `Estimated age ${group.age}`}<span className="ml-2 text-[10px] text-zinc-500">{group.count} {group.count === 1 ? "record" : "records"}</span></span><span className="font-mono text-zinc-200">{formatMoney(group.income)}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-cyan-400/60" style={{ width: `${group.percent}%` }} /></div></li>)}</ul> : <p className="mt-5 text-xs text-zinc-500">Record income to see earnings by estimated age.</p>}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-4 text-xs"><span className="text-zinc-500">Total recorded earnings</span><span className="font-mono text-zinc-200">{formatMoney(report.totalIncome)}</span></div>
    </section>}
  </div>;
}
