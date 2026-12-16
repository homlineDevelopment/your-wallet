import { ArrowDownRight, ArrowUpRight, TrendingUp } from "lucide-react";
import { formatMoney, fromPaise, toPaise } from "@/lib/finance/money";
import type { FinancialReport } from "@/lib/finance/types";
import { usePlanning } from "@/components/planning/PlanningProvider";

export default function FinancialCards({ report, bankId }: { report: FinancialReport; bankId: string }) {
  const { overview } = usePlanning();
  const balance = overview?.status === "ready" ? overview.data.balances.find(b => b.bank_id === bankId) : null;
  const available = balance ? fromPaise(toPaise(report.balance) - toPaise(balance.reserved)) : null;
  const cards = [
    { label: "Total balance", value: report.balance, hint: "All-time income minus expenses", color: "text-foreground", icon: <span className="text-cyan-400">NET</span> },
    { label: "Reserved savings", value: balance?.reserved ?? null, hint: overview?.status === "setup" ? "Savings setup is pending" : "Money allocated to savings goals", color: "text-emerald-400", icon: null },
    { label: "Available balance", value: available, hint: "Total balance minus reserved savings", color: "text-foreground", icon: null },
    { label: "Income this month", value: report.monthlyIncome, hint: "Current Indian calendar month", color: "text-emerald-400", icon: <ArrowUpRight size={15} className="text-emerald-400" /> },
    { label: "Expenses this month", value: report.monthlyExpenses, hint: "Current Indian calendar month", color: "text-rose-400", icon: <ArrowDownRight size={15} className="text-rose-400" /> },
    { label: "Total recorded earnings", value: report.totalIncome, hint: "All-time recorded income", color: "text-foreground", icon: <TrendingUp size={15} className="text-emerald-400" /> },
  ];
  return <div data-ui="financial-grid" className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-3">
    {cards.map(card => <div key={card.label} data-ui="financial-card" data-primary={card.label === "Total balance" || undefined} className="min-w-0 rounded-2xl border border-white/10 bg-zinc-900/60 p-3.5 backdrop-blur-md sm:p-5">
      <div className="mb-2 flex items-start justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400"><span>{card.label}</span><span className="shrink-0">{card.icon}</span></div>
      <p className={`overflow-x-auto whitespace-nowrap font-mono text-lg font-bold tracking-tight tabular-nums sm:text-xl ${card.color}`} title={card.value === null ? undefined : formatMoney(card.value)}>{card.value === null ? overview ? "Unavailable" : "Loading..." : formatMoney(card.value)}</p>
      <p className="mt-1.5 text-[10px] leading-relaxed text-zinc-500">{card.hint}</p>
    </div>)}
  </div>;
}
