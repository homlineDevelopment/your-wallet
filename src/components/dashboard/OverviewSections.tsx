import { ArrowDownLeft, ArrowUpRight, Briefcase, Eye, FolderPlus, Home, Inbox, PiggyBank, Plus, Star, User, Wallet, type LucideIcon } from "lucide-react";
import { inr, type MockFolder, type MockTransaction } from "./mock-data";
import styles from "./dashboard.module.css";

type Action = { onAction: (name: string) => void };

export function StatCards({ income, expense, balance }: { income: number; expense: number; balance: number }) {
  const net = income - expense;
  const cards = [
    { label: "Total Balance", value: balance, Icon: Wallet, dark: true },
    { label: "Total Income", value: income, Icon: ArrowDownLeft },
    { label: "Total Expenses", value: expense, Icon: ArrowUpRight },
    { label: net >= 0 ? "Net Savings" : "Net Deficit", value: net, Icon: PiggyBank },
  ];
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
    {cards.map(({ label, value, Icon, dark }, i) => (
      <div key={label} style={{ animationDelay: `${i * 70}ms` }}
        className={`${styles.rise} rounded-2xl p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${dark ? "bg-forest text-paper" : "border border-forest/10 bg-white text-forest"}`}>
        <div className="flex items-center justify-between text-sm opacity-80">{label}
          <span className={`grid h-9 w-9 place-items-center rounded-lg ${dark ? "bg-white/10 text-gold" : "bg-gold/15 text-gold"}`}><Icon size={18} /></span>
        </div>
        <p className={`mt-3 font-display text-3xl ${!dark && value < 0 ? "text-red-700" : ""}`}>{inr(value)}</p>
      </div>
    ))}
  </div>;
}

const icons: Record<string, LucideIcon> = { Personal: User, Business: Briefcase, Family: Home };

export function FinancialFolders({ folders, onAction }: { folders: MockFolder[] } & Action) {
  return <section>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-display text-xl text-forest">Financial Folders</h2>
      <button type="button" onClick={() => onAction("Create Folder")} className="inline-flex items-center gap-2 rounded-lg border border-gold px-3 py-2 text-sm text-forest transition hover:bg-gold/10"><FolderPlus size={16} />Create Folder</button>
    </div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {folders.map(f => {
        const Icon = icons[f.name] ?? Star;
        const net = f.income - f.expense;
        return <div key={f.name} className="rounded-2xl border border-forest/10 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-forest text-gold"><Icon size={18} /></span>
            <div><p className="font-display text-lg text-forest">{f.name}</p>{f.custom && <p className="text-xs text-gold">Custom</p>}</div>
          </div>
          <dl className="mt-4 space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-forest/60">Income</dt><dd>{inr(f.income)}</dd></div>
            <div className="flex justify-between"><dt className="text-forest/60">Expenses</dt><dd>{inr(f.expense)}</dd></div>
            <div className="flex justify-between border-t border-forest/10 pt-1.5 font-medium"><dt>Net</dt><dd className={net < 0 ? "text-red-700" : "text-forest"}>{inr(net)}</dd></div>
          </dl>
          <button type="button" onClick={() => onAction(`${f.name} Folder`)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-paper py-2 text-sm text-forest transition hover:bg-gold/20"><Eye size={15} />View Folder<span className="sr-only">: {f.name}</span></button>
        </div>;
      })}
    </div>
  </section>;
}

export function RecentTransactions({ transactions, onAction }: { transactions: MockTransaction[] } & Action) {
  return <section className="min-w-0 rounded-2xl border border-forest/10 bg-white p-5 shadow-xs">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-display text-xl text-forest">Recent Transactions</h2>
      <button type="button" onClick={() => onAction("Transactions")} className="rounded-lg bg-forest px-3 py-2 text-sm text-paper transition hover:bg-forest/90">View All Transactions</button>
    </div>
    <div className="overflow-x-auto" role="region" aria-label="Recent mock transactions" tabIndex={0}>
      <table className="w-full min-w-[760px] text-left text-sm">
        <caption className="sr-only">Illustrative recent transactions, not the complete period ledger.</caption>
        <thead className="text-xs uppercase tracking-wide text-forest/50"><tr>{["Date", "Activity", "Category", "Folder", "Payment", "Type", "Amount"].map((h, i) => <th scope="col" key={h} className={`pb-3 font-medium ${i === 6 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-forest/10">{transactions.map(t => <tr key={t.id} className="transition hover:bg-paper/60">
          <td className="py-3 text-forest/70">{t.date}</td><td className="font-medium text-forest">{t.activity}</td>
          <td>{t.category}</td><td>{t.folder}</td><td>{t.method}</td>
          <td><span className={`rounded-full px-2.5 py-1 text-xs ${t.type === "Income" ? "bg-emerald-100 text-emerald-800" : "bg-gold/15 text-[#7a5d1c]"}`}>{t.type}</span></td>
          <td className={`text-right font-medium ${t.type === "Income" ? "text-emerald-700" : "text-forest"}`}>{t.type === "Income" ? "+" : "−"}{inr(t.amount)}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}

export function EmptyState({ onAction }: Action) {
  return <div className={`${styles.rise} grid place-items-center rounded-2xl border border-dashed border-gold/60 bg-white px-6 py-16 text-center`}>
    <span className="grid h-16 w-16 place-items-center rounded-2xl bg-gold/15 text-gold"><Inbox size={30} /></span>
    <h2 className="mt-5 font-display text-2xl text-forest">Your financial story starts here</h2>
    <p className="mt-2 max-w-md text-sm text-forest/70">No transactions yet. Add your first income or expense, or create a folder to organise Personal, Business and Family finances.</p>
    <div className="mt-6 flex flex-wrap justify-center gap-3">
      <button type="button" onClick={() => onAction("Add Transaction")} className="inline-flex items-center gap-2 rounded-lg bg-forest px-4 py-2.5 text-sm text-paper"><Plus size={16} />Add Transaction</button>
      <button type="button" onClick={() => onAction("Create Folder")} className="inline-flex items-center gap-2 rounded-lg border border-gold px-4 py-2.5 text-sm text-forest"><FolderPlus size={16} />Create Folder</button>
    </div>
  </div>;
}
