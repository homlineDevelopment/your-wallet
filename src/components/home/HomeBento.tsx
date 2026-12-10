import type { ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, ChartNoAxesCombined, Check, Landmark, LockKeyhole, Plus, ShieldCheck } from "lucide-react";
import styles from "./HomeBento.module.css";

function FeatureCard({ title, description, icon, className, children }: {
  title: string; description: string; icon: ReactNode; className: string; children: ReactNode;
}) {
  return <article className={`${styles.card} relative overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/65 p-5 backdrop-blur-sm sm:p-6 ${className}`}>
    <div className={`${styles.featureIntro} relative z-10`}>
      <div className={`${styles.featureHeading} flex items-center gap-2.5`}>
        <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.025] text-zinc-400">{icon}</span>
        <h3 className="text-sm font-semibold tracking-tight text-zinc-100">{title}</h3>
      </div>
      <p className={`${styles.featureDescription} mt-3 max-w-[30ch] text-xs leading-relaxed text-zinc-400`}>{description}</p>
    </div>
    {children}
  </article>;
}

/** Decorative interface fragments illustrate features without inventing financial records. */
function BankIllustration() {
  return <div aria-hidden="true" className={`${styles.preview} relative mx-auto mt-6 w-full max-w-64 select-none md:mt-0 md:max-w-none`}>
    <div className="rounded-xl border border-white/10 bg-zinc-950/70 p-3 shadow-xl">
      <div className="mb-3 flex items-center justify-between border-b border-white/5 pb-2 text-[9px] uppercase tracking-[0.14em] text-zinc-500"><span>My Wallets</span><Plus size={11} /></div>
      <div className="space-y-1.5">
        {["Personal", "Business", "Family"].map((name, index) => <div key={name} className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 ${index === 0 ? "border-white/10 bg-white/[0.045]" : "border-white/5 bg-white/[0.015]"}`}>
          <Landmark size={12} strokeWidth={1.5} className="text-zinc-500" /><span className="text-[10px] text-zinc-300">{name}</span><LockKeyhole size={10} className="ml-auto text-zinc-600" />
        </div>)}
      </div>
    </div>
  </div>;
}

function TrackingIllustration() {
  return <div aria-hidden="true" className={`${styles.preview} mt-4 space-y-2 select-none`}>
    <div className="flex items-center gap-3 rounded-xl border border-white/5 bg-black/25 px-3 py-2">
      <span className="grid h-7 w-7 place-items-center rounded-lg border border-emerald-500/15 bg-emerald-500/[0.06] text-emerald-400/80"><ArrowUpRight size={13} /></span>
      <span className="text-[10px] text-zinc-400">Income</span><span className="ml-auto h-1.5 w-16 rounded-full bg-zinc-700/60" /><Plus size={11} className="text-emerald-400/70" />
    </div>
    <div className="flex items-center gap-3 rounded-xl border border-white/5 bg-black/25 px-3 py-2">
      <span className="grid h-7 w-7 place-items-center rounded-lg border border-rose-500/15 bg-rose-500/[0.06] text-rose-400/80"><ArrowDownLeft size={13} /></span>
      <span className="text-[10px] text-zinc-400">Expense</span><span className="ml-auto h-1.5 w-11 rounded-full bg-zinc-700/60" /><span className="w-[11px] text-center text-xs text-rose-400/70">−</span>
    </div>
  </div>;
}

function SummaryIllustration() {
  return <div aria-hidden="true" className={`${styles.preview} mt-4 select-none rounded-xl border border-white/5 bg-black/25 px-3 pt-3`}>
    <div className="flex items-center justify-between text-[9px] text-zinc-500"><span>Monthly overview</span><div className="flex gap-2"><span className="flex items-center gap-1"><span className="h-1 w-1 rounded-full bg-emerald-400/60" />In</span><span className="flex items-center gap-1"><span className="h-1 w-1 rounded-full bg-rose-400/60" />Out</span></div></div>
    <svg viewBox="0 0 280 82" className="mt-2 h-16 w-full" fill="none" focusable="false">
      {[20, 44, 68].map(y => <path key={y} d={`M0 ${y}H280`} stroke="white" strokeOpacity=".045" strokeDasharray="3 4" />)}
      {[{ x: 18, height: 24, expense: 16 }, { x: 61, height: 37, expense: 26 }, { x: 104, height: 30, expense: 18 }, { x: 147, height: 49, expense: 28 }, { x: 190, height: 40, expense: 21 }, { x: 233, height: 57, expense: 32 }].map(bar => <g key={bar.x}><rect x={bar.x} y={74 - bar.height} width="9" height={bar.height} rx="2" fill="#34d399" fillOpacity=".32" /><rect x={bar.x + 12} y={74 - bar.expense} width="9" height={bar.expense} rx="2" fill="#fb7185" fillOpacity=".24" /></g>)}
      <path d="M8 53L50 46L93 49L136 30L179 36L222 21L272 24" stroke="#a1a1aa" strokeOpacity=".6" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </div>;
}

function PrivacyIllustration() {
  return <div aria-hidden="true" className={`${styles.preview} relative mx-auto mt-6 w-full max-w-64 select-none md:mt-0 md:max-w-none`}>
    <div className="rounded-xl border border-white/10 bg-zinc-950/70 p-4">
      <div className="mb-4 flex items-center justify-between border-b border-white/5 pb-3"><span className="text-[9px] uppercase tracking-[0.14em] text-zinc-500">Your records</span><span className="flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-1 text-[8px] text-zinc-400"><LockKeyhole size={8} />Private</span></div>
      {["w-4/5", "w-3/5", "w-2/3"].map((width, index) => <div key={width} className={`flex items-center gap-2.5 ${index ? "mt-3" : ""}`}><span className="grid h-5 w-5 shrink-0 place-items-center rounded-md border border-white/5 bg-white/[0.025]"><Check size={9} className="text-zinc-600" /></span><span className={`h-1.5 rounded-full bg-zinc-800 ${width}`} /></div>)}
    </div>
    <span className="absolute -right-2 -bottom-2 grid h-11 w-11 place-items-center rounded-2xl border border-white/15 bg-zinc-900 shadow-xl"><ShieldCheck size={20} strokeWidth={1.4} className="text-zinc-300" /></span>
  </div>;
}

export default function HomeBento() {
  return <section aria-labelledby="home-features-title" className={`${styles.reveal} ${styles.bento} grid grid-cols-1 gap-3 sm:grid-cols-12`}>
    <h2 id="home-features-title" className="sr-only">A clearer view of your finances</h2>
    <FeatureCard title="Multiple private wallets." description="Separate spaces for personal, business and family finances." icon={<Landmark size={15} strokeWidth={1.6} />} className="sm:col-span-7 md:grid md:grid-cols-[1fr_0.9fr] md:items-center md:gap-5">
      <BankIllustration />
    </FeatureCard>
    <FeatureCard title="Every in. Every out." description="A simple record of income and expenses, as life happens." icon={<ArrowUpRight size={15} />} className="sm:col-span-5">
      <TrackingIllustration />
    </FeatureCard>
    <FeatureCard title="A little more clarity." description="Understand your cash flow with monthly summaries and balance history." icon={<ChartNoAxesCombined size={15} strokeWidth={1.6} />} className="sm:col-span-5">
      <SummaryIllustration />
    </FeatureCard>
    <FeatureCard title="Your records. Only yours." description="Your wallets and transactions stay private to your account." icon={<ShieldCheck size={15} strokeWidth={1.6} />} className="sm:col-span-7 md:grid md:grid-cols-[1fr_0.9fr] md:items-center md:gap-5">
      <PrivacyIllustration />
    </FeatureCard>
  </section>;
}
