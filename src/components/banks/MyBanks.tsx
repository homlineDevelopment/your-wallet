"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, CircleAlert, Wallet, Loader2, LockKeyhole, Plus, RefreshCw, Trash2, Target, CalendarClock } from "lucide-react";
import Link from "next/link";
import BankHeader from "./BankHeader";
import CreateBankDialog from "./CreateBankDialog";
import DeleteWalletDialog from "./DeleteWalletDialog";

export type BankRecord = { id: string; name: string; created_at: string };
type Props = { banks: BankRecord[]; fullName: string; username: string; ownerAge: number | null; loadError: boolean };

function createdDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export default function MyBanks({ banks, fullName, username, ownerAge, loadError }: Props) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<BankRecord | null>(null);
  const [notice, setNotice] = useState<{ message: string; warning: boolean } | null>(null);
  const [refreshing, startRefresh] = useTransition();
  function refresh() { startRefresh(() => router.refresh()); }

  return <div className="flex min-h-dvh flex-col">
    <BankHeader username={username} fullName={fullName} />

    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <div data-ui="page-heading">
          <div><p data-ui="eyebrow">YOUR PERSONAL FINANCE HUB</p><h1>Overview</h1><p data-ui="page-description">A clear view of your money, one wallet at a time.</p></div>
          <span data-ui="currency-badge">INR <span aria-hidden="true">&middot;</span> Indian Rupee</span>
        </div>
        <section data-ui="welcome" aria-labelledby="welcome-title">
          <div data-ui="welcome-copy"><p data-ui="eyebrow">YOUR MONEY. YOUR PACE.</p><h2 id="welcome-title">Welcome{fullName.trim() ? `, ${fullName.trim().split(/\s+/)[0]}` : " back"}.<br /><span>Make room for your plans.</span></h2><p>Keep everyday spending organised and your next goal in sight.</p><button type="button" onClick={() => { setNotice(null); setCreating(true); }} className="btn-primary"><Plus size={17} />Create Wallet</button></div>
          <div data-ui="welcome-art" aria-hidden="true"><div data-ui="illustrated-wallet"><span><Wallet size={24} />YOUR WALLET</span><strong>A little more<br />clarity.</strong><div><span>PERSONAL FINANCE</span><span>INR</span></div></div></div>
        </section>
        <div data-ui="overview-columns">
        <section data-ui="wallet-section" aria-labelledby="wallets-title">
          <div data-ui="section-heading"><div><h2 id="wallets-title">My Wallets {!loadError && <span data-ui="count">{banks.length}</span>}</h2><p>Your everyday money, neatly organised.</p></div><span data-ui="private-label"><LockKeyhole size={13} />Private to you</span></div>
        {notice && <p role="status" className={`${notice.warning ? "notice-error" : "notice-info"} mb-5`}>{notice.warning ? <CircleAlert size={15} className="mt-0.5 shrink-0" /> : <Check size={15} className="mt-0.5 shrink-0 text-emerald-400" />}{notice.message}</p>}
        {loadError ? <div role="alert" className="rounded-2xl border border-rose-500/20 bg-zinc-900/40 p-6 text-center">
          <CircleAlert size={20} className="mx-auto mb-3 text-zinc-500" /><p className="text-sm">Your wallets could not be loaded.</p><p className="mt-2 text-xs text-zinc-500">Check your connection and try again.</p>
          <button type="button" disabled={refreshing} onClick={refresh} className="btn-secondary mt-5">{refreshing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}Try again</button>
        </div> : banks.length === 0 ? <section className="rounded-2xl border border-dashed border-white/15 bg-zinc-900/30 px-5 py-14 text-center sm:py-20">
          <span className="mx-auto mb-5 grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-zinc-900/60 text-zinc-500"><Wallet size={22} strokeWidth={1.5} /></span>
          <h2 className="text-sm font-medium">A fresh start for your finances</h2>
          <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-zinc-500">Create your first wallet for your personal, business or family records.</p>
          <button type="button" onClick={() => setCreating(true)} className="btn-secondary mt-6"><Plus size={14} />Create your first wallet</button>
        </section> : <>
          <div data-ui="wallet-grid">
            {banks.map((bank, index) => <article key={bank.id} data-ui="wallet-card">
              <Link href={`/dashboard?bank=${bank.id}`} data-ui="wallet-link">
                <div data-ui="wallet-card-top"><span data-ui="wallet-icon" data-tone={index % 3}><Wallet size={21} strokeWidth={1.6} /></span><span data-ui="wallet-number">{String(index + 1).padStart(2, "0")}</span></div>
                <h3>{bank.name}</h3><p>Created {createdDate(bank.created_at)}</p>
                <span data-ui="wallet-open">Open wallet <span className="sr-only">{bank.name}</span><ArrowUpRight size={17} /></span>
              </Link>
              <div data-ui="wallet-card-footer"><span>Personal wallet <span aria-hidden="true">&middot;</span> INR</span><button type="button" onClick={() => { setNotice(null); setDeleting(bank); }} aria-label={`Delete wallet ${bank.name}`} title="Delete wallet"><Trash2 size={15} /></button></div>
            </article>)}
          </div>
        </>}
        </section>
        <aside data-ui="quick-access" aria-labelledby="quick-access-title"><div data-ui="section-heading"><div><h2 id="quick-access-title">Make your next move</h2><p>A little planning goes a long way.</p></div></div>
          <Link href="/dashboard/goals" data-ui="shortcut"><span data-ui="shortcut-icon"><Target size={22} /></span><div><h3>Save with purpose</h3><p>Turn something you want into a goal you can work towards.</p><span>Explore savings <ArrowUpRight size={15} /></span></div></Link>
          <Link href="/dashboard/payments" data-ui="shortcut" data-tone="blue"><span data-ui="shortcut-icon"><CalendarClock size={22} /></span><div><h3>Stay one step ahead</h3><p>Keep upcoming payments in view with simple reminders.</p><span>View reminders <ArrowUpRight size={15} /></span></div></Link>
          <p data-ui="privacy-note"><LockKeyhole size={14} /><span>Your records stay in your account.<br />You decide what to track.</span></p>
        </aside></div>
        {ownerAge !== null && <p className="mt-5 text-[11px] leading-relaxed text-zinc-500">Estimated owner age: {ownerAge} · Shared across your banks. Estimates use the date your age was recorded, not your actual birthday.</p>}

    </main>
    <footer className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 pb-5 text-[10px] text-zinc-600 sm:px-6"><span>My Money. My Records. My Control.</span><span>INR · Asia/Kolkata</span></footer>
    {creating && <CreateBankDialog ownerAge={ownerAge} onClose={() => setCreating(false)} onCreated={(_bankId, warning) => { setCreating(false); setNotice({ message: warning ?? "Wallet created. Your financial space is ready.", warning: Boolean(warning) }); }} />}
    {deleting && <DeleteWalletDialog wallet={deleting} onClose={() => setDeleting(null)} onDeleted={message => { setDeleting(null); setNotice({ message, warning: false }); }} />}
  </div>;
}

