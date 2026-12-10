"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, CircleAlert, Wallet, Loader2, LockKeyhole, Plus, RefreshCw, Trash2 } from "lucide-react";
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
        <div className="mb-7 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-1 text-[10px] uppercase tracking-[0.18em] text-zinc-500">Your financial space</p>
            <h1 className="font-display text-4xl tracking-wide sm:text-5xl">My Wallets</h1>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">Keep your money records in one place. Private, simple, yours.</p>
          </div>
          <button type="button" onClick={() => { setNotice(null); setCreating(true); }} className="btn-primary"><Plus size={15} />Create Wallet</button>
        </div>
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
          <div className="mb-3 flex items-center justify-between text-[10px] uppercase tracking-wider text-zinc-500"><span>{banks.length} {banks.length === 1 ? "wallet" : "wallets"}</span><span className="flex items-center gap-1.5"><LockKeyhole size={11} />Only you</span></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {banks.map(bank => <article key={bank.id} className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/40">
              <Link href={`/dashboard?bank=${bank.id}`} className="group flex min-w-0 flex-col p-5 text-left transition hover:bg-white/5">
              <div className="mb-6 flex w-full items-center justify-between"><span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-black/20 text-emerald-400"><Wallet size={16} strokeWidth={1.5} /></span><ArrowUpRight size={15} className="text-zinc-600 transition group-hover:text-zinc-300" /></div>
              <h2 className="w-full break-words text-sm font-semibold text-zinc-200">{bank.name}</h2>
              <p className="mt-1.5 text-[10px] text-zinc-500">Created {createdDate(bank.created_at)}</p>
              <span className="mt-5 border-t border-white/5 pt-3 text-[11px] text-zinc-400">Open wallet <span className="sr-only">{bank.name}</span></span>
              </Link>
              <div className="border-t border-white/5 px-5 py-2"><button type="button" onClick={() => { setNotice(null); setDeleting(bank); }} aria-label={`Delete wallet ${bank.name}`} className="inline-flex min-h-11 items-center gap-2 text-xs text-rose-300 hover:text-rose-200"><Trash2 size={14} />Delete wallet</button></div>
            </article>)}
          </div>
        </>}
        {ownerAge !== null && <p className="mt-5 text-[11px] leading-relaxed text-zinc-500">Estimated owner age: {ownerAge} · Shared across your banks. Estimates use the date your age was recorded, not your actual birthday.</p>}

    </main>
    <footer className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 pb-5 text-[10px] text-zinc-600 sm:px-6"><span>My Money. My Records. My Control.</span><span>INR · Asia/Kolkata</span></footer>
    {creating && <CreateBankDialog ownerAge={ownerAge} onClose={() => setCreating(false)} onCreated={(_bankId, warning) => { setCreating(false); setNotice({ message: warning ?? "Wallet created. Your financial space is ready.", warning: Boolean(warning) }); }} />}
    {deleting && <DeleteWalletDialog wallet={deleting} onClose={() => setDeleting(null)} onDeleted={message => { setDeleting(null); setNotice({ message, warning: false }); }} />}
  </div>;
}

