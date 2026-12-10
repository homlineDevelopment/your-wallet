import { ArrowDownLeft, ArrowUpRight, FolderClosed, Target } from "lucide-react";

const folders = [
  { name: "Household", amount: "₹1,24,000" },
  { name: "Savings", amount: "₹2,10,500" },
  { name: "Travel", amount: "₹38,750" },
  { name: "Business", amount: "₹1,13,000" },
];
const bars = [48, 62, 40, 74, 58, 86];
const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function DashboardPreview() {
  return (
    <div className="relative animate-rise [animation-delay:200ms]">
      <div className="rounded-2xl border border-forest/10 bg-white p-5 shadow-[0_30px_80px_-30px_rgba(11,59,46,.35)] sm:p-7">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs uppercase tracking-widest text-ink/50">Net position · Dec 2026</p>
            <p className="mt-1 font-display text-4xl text-forest sm:text-5xl">₹4,86,250</p>
          </div>
          <span className="rounded-full bg-forest-soft px-3 py-1 text-xs font-medium text-forest">+12.4%</span>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-paper p-4">
            <ArrowDownLeft size={16} className="text-forest" />
            <p className="mt-2 text-xs text-ink/55">Income</p>
            <p className="font-medium">₹92,000</p>
          </div>
          <div className="rounded-xl bg-paper p-4">
            <ArrowUpRight size={16} className="text-gold" />
            <p className="mt-2 text-xs text-ink/55">Expenses</p>
            <p className="font-medium">₹58,430</p>
          </div>
        </div>
        <div className="mt-6 flex h-28 items-end gap-3">
          {bars.map((h, i) => (
            <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
              <div className={`w-full rounded-t-md transition-colors duration-300 hover:bg-forest ${i === 5 ? "bg-forest" : "bg-forest/20"}`} style={{ height: `${h}%` }} />
              <span className="text-[10px] text-ink/45">{months[i]}</span>
            </div>
          ))}
        </div>
        <ul className="mt-6 divide-y divide-forest/10 border-t border-forest/10">
          {folders.map((f) => (
            <li key={f.name} className="flex items-center justify-between py-3 text-sm">
              <span className="flex items-center gap-2.5 text-ink/80"><FolderClosed size={16} className="text-gold" />{f.name}</span>
              <span className="font-medium tabular-nums">{f.amount}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="absolute -bottom-6 -left-4 hidden w-56 rounded-xl bg-forest p-4 text-paper shadow-xl sm:block">
        <Target size={16} className="text-gold" />
        <p className="mt-2 text-xs text-paper/60">Goal · Emergency fund</p>
        <p className="font-display text-xl">₹3,00,000</p>
        <div className="mt-3 h-1.5 rounded-full bg-paper/15"><div className="h-full w-[70%] rounded-full bg-gold" /></div>
      </div>
    </div>
  );
}
