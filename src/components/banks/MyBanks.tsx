"use client";

import { preloadOnIntent } from "@/lib/preload";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { ArrowUpRight, Check, CircleAlert, Wallet, Loader2, Plus, RefreshCw, Trash2, Target, CalendarClock, Pencil } from "lucide-react";
import Link from "next/link";
import { usePlanning } from "@/components/planning/PlanningProvider";
import BankHeader from "./BankHeader";
const dialogLoading = () => <p role="status" className="notice-info">Opening wallet form…</p>;
const CreateBankDialog = dynamic(() => import("./CreateBankDialog"), { loading: dialogLoading });
const DeleteWalletDialog = dynamic(() => import("./DeleteWalletDialog"), { loading: dialogLoading });
const RenameWalletDialog = dynamic(() => import("./RenameWalletDialog"), { loading: dialogLoading });

export type BankRecord = { id: string; name: string; created_at: string };
type Props = { banks: BankRecord[]; fullName: string; username: string; ownerAge: number | null; loadError: boolean };

const createdFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
function createdDate(value: string) {
  return createdFormat.format(new Date(value));
}

const createIntent = preloadOnIntent(() => import("./CreateBankDialog"));
const renameIntent = preloadOnIntent(() => import("./RenameWalletDialog"));
const deleteIntent = preloadOnIntent(() => import("./DeleteWalletDialog"));
const walletIntent = preloadOnIntent(() => import("../finance/BankWorkspace"));
const planningIntent = preloadOnIntent(() => import("../planning/PlanningWorkspace"));

export default function MyBanks({ banks, fullName, username, ownerAge, loadError }: Props) {
  const router = useRouter();
  const { refresh: refreshPlanning } = usePlanning();
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<BankRecord | null>(null);
  const [renaming, setRenaming] = useState<BankRecord | null>(null);
  const [notice, setNotice] = useState<{ message: string; warning: boolean } | null>(null);
  const [refreshing, startRefresh] = useTransition();
  function refresh() { startRefresh(() => router.refresh()); }

  return <div className="flex min-h-dvh flex-col">
    <BankHeader username={username} fullName={fullName} />

    <main id="dashboard-content" data-ui="wallet-directory" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
      <div data-ui="page-heading" data-enter>
        <div><h1>Your wallets</h1><p data-ui="page-description">{banks.length ? "Open a wallet to view its balance or record a transaction." : "Track your income and expenses in one place."}</p></div>
        {(banks.length > 0 || loadError) && <button type="button" {...createIntent} onClick={() => { setNotice(null); setCreating(true); }} className="btn-primary"><Plus size={18} />Create wallet</button>}
      </div>
      {notice && <p role="status" className={`${notice.warning ? "notice-error" : "notice-info"} mb-5`}>{notice.warning ? <CircleAlert size={16} className="shrink-0" /> : <Check size={16} className="shrink-0" />}{notice.message}</p>}
      <div data-ui="overview-columns">
        <section data-ui="wallet-section" aria-labelledby="wallets-title">
          <h2 id="wallets-title" className="sr-only">Wallet directory</h2>
          {loadError ? <div role="alert" data-ui="empty-wallets"><CircleAlert size={28} /><h3>Wallets could not be loaded</h3><p>Check your connection and try again.</p><button type="button" disabled={refreshing} onClick={refresh} className="btn-secondary">{refreshing ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}Try again</button></div>
            : banks.length === 0 ? <div data-ui="empty-wallets"><span data-ui="empty-wallet-icon"><Wallet size={28} strokeWidth={1.5} /></span><h3>Create your first wallet</h3><p>Give your wallet a name, like Personal or Family.</p><button type="button" {...createIntent} onClick={() => { setNotice(null); setCreating(true); }} className="btn-primary"><Plus size={18} />Create wallet</button></div>
            : <div data-ui="wallet-grid">{banks.map(bank => <article key={bank.id} data-ui="wallet-card" className="card">
              <Link href={`/dashboard?bank=${bank.id}`} data-ui="wallet-link" {...walletIntent}>
                <span data-ui="wallet-icon"><Wallet size={24} strokeWidth={1.5} /></span>
                <div data-ui="wallet-identity"><h3>{bank.name}</h3><p>Created {createdDate(bank.created_at)}</p></div>
                <span data-ui="wallet-open">Open wallet <span className="sr-only">{bank.name}</span><ArrowUpRight size={19} /></span>
              </Link>
              <div data-ui="wallet-card-footer"><button type="button" {...renameIntent} onClick={() => { setNotice(null); setRenaming(bank); }} aria-label={`Rename wallet ${bank.name}`} title="Rename wallet"><Pencil size={16} /><span>Rename</span></button><button type="button" {...deleteIntent} onClick={() => { setNotice(null); setDeleting(bank); }} aria-label={`Delete wallet ${bank.name}`} title="Delete wallet"><Trash2 size={16} /><span>Delete wallet</span></button></div>
            </article>)}</div>}
        </section>
        <aside data-ui="quick-access" aria-labelledby="quick-access-title">
          <div data-ui="section-heading"><h2 id="quick-access-title">Plan ahead</h2></div>
          <Link href="/dashboard/goals" data-ui="shortcut" {...planningIntent} className="card"><Target size={22} strokeWidth={1.5} /><div><h3>Savings goals</h3><p>Track progress toward a target.</p></div><ArrowUpRight size={18} aria-hidden="true" /></Link>
          <Link href="/dashboard/payments" data-ui="shortcut" {...planningIntent} className="card"><CalendarClock size={22} strokeWidth={1.5} /><div><h3>Payment reminders</h3><p>See when your next bill is due.</p></div><ArrowUpRight size={18} aria-hidden="true" /></Link>
        </aside>
      </div>
    </main>
    <footer data-ui="workspace-footer"><span>Pockwall</span><span>INR &middot; Asia/Kolkata</span></footer>
    {creating && <CreateBankDialog ownerAge={ownerAge} onClose={() => setCreating(false)} onCreated={(_bankId, warning) => { setCreating(false); setNotice({ message: warning ?? "Wallet created. Your financial space is ready.", warning: Boolean(warning) }); }} />}
    {deleting && <DeleteWalletDialog wallet={deleting} onClose={() => setDeleting(null)} onDeleted={message => { setDeleting(null); setNotice({ message, warning: false }); void refreshPlanning(true); }} />}
    {renaming && <RenameWalletDialog wallet={renaming} onClose={() => setRenaming(null)} onRenamed={message => { setRenaming(null); setNotice({ message, warning: false }); void refreshPlanning(true); }} />}
  </div>;
}
