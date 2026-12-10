import { ArrowUpRight, Landmark, ShieldCheck, UserRound, Users, WalletCards } from "lucide-react";
import type { GrowthMonth, Overview } from "@/lib/admin/types";

const number = (value: number) => new Intl.NumberFormat("en-IN").format(value);
const monthName = (value: string) => new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "Asia/Kolkata" }).format(new Date(`${value}T00:00:00Z`));

export default function AdminOverview({ overview, growth }: { overview: Overview; growth: GrowthMonth[] }) {
  const cards = [ { label: "Registered users", value: overview.total_registered_users, icon: Users, note: "All non-anonymous accounts" },
    { label: "Active users", value: overview.active_users, icon: ShieldCheck, note: "Accounts with access enabled" },
    { label: "Suspended users", value: overview.suspended_users, icon: UserRound, note: "Access currently restricted" },
    { label: "Banks created", value: overview.total_banks, icon: Landmark, note: "Includes archived workspaces" },
    { label: "Recorded transactions", value: overview.total_transactions, icon: WalletCards, note: "Includes retained deleted records" } ];
  const maximum = Math.max(1, ...growth.map(row => row.registrations));
  const yearTotal = growth.reduce((sum, row) => sum + row.registrations, 0);
  return <div className="space-y-6">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{cards.map(({ label, value, icon: Icon, note }) => <section key={label} className="rounded-2xl border border-white/10 bg-zinc-900/35 p-5">
      <div className="flex items-center justify-between gap-3"><h2 className="text-xs text-zinc-400">{label}</h2><Icon size={16} strokeWidth={1.6} className="text-zinc-600" /></div>
      <p className="mt-4 font-mono text-3xl font-medium tracking-tight text-zinc-100 tabular-nums">{number(value)}</p><p className="mt-2 text-[10px] text-zinc-600">{note}</p>
    </section>)}</div>
    <section className="rounded-2xl border border-white/10 bg-zinc-900/30 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-sm font-medium">Registration growth</h2><p className="mt-1.5 text-[11px] text-zinc-500">Last 12 calendar months · India time</p></div>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 font-mono text-xs text-zinc-300"><ArrowUpRight size={13} />{number(yearTotal)} registrations</span></div>
      {yearTotal === 0 && <p role="status" className="mt-5 text-xs text-zinc-500">No registrations during this period. Your chart will update when accounts are created.</p>}
      <div className="mt-7 overflow-x-auto">
        <div role="img" aria-label={`Monthly registrations over the last 12 months: ${growth.map(row => `${row.month}: ${row.registrations}`).join(', ')}`} className="flex h-56 min-w-[480px] items-end gap-2 sm:gap-3">
          {growth.map(row => <div key={row.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
            <span className="font-mono text-[10px] text-zinc-400">{number(row.registrations)}</span>
            <div title={`${row.month}: ${number(row.registrations)} registrations`} className="w-full max-w-10 rounded-t-md bg-emerald-400/65 transition hover:bg-emerald-400/90" style={{ height: `${Math.max(row.registrations > 0 ? 2 : 0, row.registrations / maximum * 76)}%` }} />
            <span className="mt-1 text-[10px] text-zinc-500">{monthName(row.month)}</span>
          </div>)}
        </div>
      </div>
      <details className="mt-5 border-t border-white/8 pt-3"><summary className="cursor-pointer text-[11px] text-zinc-500">View registration data</summary>
        <table className="mt-3 w-full text-left text-xs"><caption className="sr-only">Monthly registration totals</caption><thead><tr className="text-zinc-500"><th className="py-2 font-normal">Month</th><th className="py-2 text-right font-normal">Registrations</th></tr></thead><tbody>{growth.map(row => <tr key={row.month} className="border-t border-white/5"><td className="py-2 text-zinc-400">{row.month.slice(0, 7)}</td><td className="text-right font-mono text-zinc-300">{number(row.registrations)}</td></tr>)}</tbody></table>
      </details>
    </section>
    <p className="text-[10px] leading-relaxed text-zinc-600">Active refers to account status, not recent sign-in activity. Counts include administrators and accounts awaiting email verification. No personal financial values are included.</p>
  </div>;
}
