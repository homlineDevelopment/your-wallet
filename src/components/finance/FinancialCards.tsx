import { ArrowDownRight, ArrowUpRight, TrendingUp } from "lucide-react";
import { formatMoney } from "@/lib/finance/money";
import type { FinancialReport } from "@/lib/finance/types";

export default function FinancialCards({ report }: { report: FinancialReport }) {
  const cards = [
    { label: "Available balance", value: report.balance, hint: "All-time income minus expenses", color: "text-foreground", icon: <span className={report.balance.startsWith("-") ? "text-rose-400" : "text-cyan-400"}>NET {report.balance.startsWith("-") ? "−" : "+"}</span> },
    { label: "Income this month", value: report.monthlyIncome, hint: "Current Indian calendar month", color: "text-emerald-400", icon: <ArrowUpRight size={15} className="text-emerald-400" /> },
    { label: "Expenses this month", value: report.monthlyExpenses, hint: "Current Indian calendar month", color: "text-rose-400", icon: <ArrowDownRight size={15} className="text-rose-400" /> },
    { label: "Total recorded earnings", value: report.totalIncome, hint: "All-time recorded income", color: "text-foreground", icon: <TrendingUp size={15} className="text-emerald-400" /> },
  ];
  return <div className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
    {cards.map(card => <div key={card.label} className="min-w-0 rounded-2xl border border-white/10 bg-zinc-900/60 p-3.5 backdrop-blur-md sm:p-5">
      <div className="mb-2 flex items-start justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400"><span>{card.label}</span><span className="shrink-0">{card.icon}</span></div>
      <p className={`overflow-x-auto whitespace-nowrap font-mono text-lg font-bold tracking-tight tabular-nums sm:text-xl ${card.color}`} title={formatMoney(card.value)}>{formatMoney(card.value)}</p>
      <p className="mt-1.5 text-[10px] leading-relaxed text-zinc-500">{card.hint}</p>
    </div>)}
  </div>;
}
