"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, CircleAlert, Wallet, Loader2, LockKeyhole, Plus, RefreshCw, Trash2, Target, CalendarClock } from "lucide-react";
import Link from "next/link";
import { usePlanning } from "@/components/planning/PlanningProvider";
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
  const { refresh: refreshPlanning } = usePlanning();
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<BankRecord | null>(null);
  const [notice, setNotice] = useState<{ message: string; warning: boolean } | null>(null);
  const [refreshing, startRefresh] = useTransition();
  function refresh() { startRefresh(() => router.refresh()); }

  return <div className="flex min-h-dvh flex-col">
    <BankHeader username={username} fullName={fullName} />

    <main id="dashboard-content" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
      <div data-ui="page-heading" data-enter>
        <div><p data-ui="eyebrow">Personal finance / Wallets</p><h1>Your wallets<span data-ui="heading-dot" aria-hidden="true">.</span></h1><p data-ui="page-description">Record income and expenses in a wallet of your own.</p></div>
        <button type="button" onClick={() => { setNotice(null); setCreating(true); }} className="btn-primary"><Plus size={18} />Create Wallet</button>
      </div>
      <div data-ui="workspace-facts" aria-label="Wallet overview"><span><Wallet size={16} /><strong>{loadError ? "Unavailable" : banks.length}</strong> {banks.length === 1 ? "wallet" : "wallets"}</span><span><span data-ui="currency-symbol" aria-hidden="true">INR</span>Indian Rupee</span><span><LockKeyhole size={15} />Personal records</span></div>
      {notice && <p role="status" className={`${notice.warning ? "notice-error" : "notice-info"} mb-5`}>{notice.warning ? <CircleAlert size={16} className="shrink-0" /> : <Check size={16} className="shrink-0" />}{notice.message}</p>}
      <div data-ui="overview-columns">
        <section data-ui="wallet-section" aria-labelledby="wallets-title">
          <div data-ui="section-heading"><h2 id="wallets-title">Wallet directory</h2><span>Income &amp; expenses</span></div>
          {loadError ? <div role="alert" data-ui="empty-wallets"><CircleAlert size={28} /><h3>Wallets could not be loaded</h3><p>Check your connection and try again.</p><button type="button" disabled={refreshing} onClick={refresh} className="btn-secondary">{refreshing ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}Try again</button></div>
            : banks.length === 0 ? <div data-ui="empty-wallets"><Wallet size={32} strokeWidth={1.5} /><h3>No wallets yet</h3><p>Create a wallet above to start recording income and expenses.</p></div>
            : <div data-ui="wallet-grid">{banks.map(bank => <article key={bank.id} data-ui="wallet-card" className="card">
              <Link href={`/dashboard?bank=${bank.id}`} data-ui="wallet-link">
                <span data-ui="wallet-icon"><Wallet size={24} strokeWidth={1.5} /></span>
                <div data-ui="wallet-identity"><h3>{bank.name}</h3><p>Created {createdDate(bank.created_at)}</p></div>
                <span data-ui="wallet-open">Open wallet <span className="sr-only">{bank.name}</span><ArrowUpRight size={19} /></span>
              </Link>
              <div data-ui="wallet-card-footer"><span><span data-ui="record-dot" aria-hidden="true" />INR records</span><button type="button" onClick={() => { setNotice(null); setDeleting(bank); }} aria-label={`Delete wallet ${bank.name}`} title="Delete wallet"><Trash2 size={16} /><span>Delete wallet</span></button></div>
            </article>)}</div>}
          {ownerAge !== null && <p data-ui="age-note">Estimated owner age: {ownerAge}. Earnings estimates use the date your age was recorded.</p>}
        </section>
        <aside data-ui="quick-access" aria-labelledby="quick-access-title">
          <div data-ui="section-heading"><h2 id="quick-access-title">Planning tools</h2></div>
          <Link href="/dashboard/goals" data-ui="shortcut" className="card"><Target size={24} strokeWidth={1.5} /><div><h3>Savings goals</h3><p>Reserve wallet funds for a target and track what remains.</p><span>View goals <ArrowUpRight size={17} /></span></div></Link>
          <Link href="/dashboard/payments" data-ui="shortcut" className="card"><CalendarClock size={24} strokeWidth={1.5} /><div><h3>Payment reminders</h3><p>Set a due date and keep upcoming payments in view.</p><span>View reminders <ArrowUpRight size={17} /></span></div></Link>
          <div data-ui="workspace-note"><LockKeyhole size={18} /><p>Payments are recorded manually. Reminders never move money automatically.</p></div>
        </aside>
      </div>
    </main>
    <footer data-ui="workspace-footer"><span>Your Wallet</span><span>INR &middot; Asia/Kolkata</span></footer>
    {creating && <CreateBankDialog ownerAge={ownerAge} onClose={() => setCreating(false)} onCreated={(_bankId, warning) => { setCreating(false); setNotice({ message: warning ?? "Wallet created. Your financial space is ready.", warning: Boolean(warning) }); }} />}
    {deleting && <DeleteWalletDialog wallet={deleting} onClose={() => setDeleting(null)} onDeleted={message => { setDeleting(null); setNotice({ message, warning: false }); void refreshPlanning(true); }} />}
  </div>;
}

