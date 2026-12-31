"use client";

import { preloadOnIntent } from "@/lib/preload";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { ArrowUpRight, Check, CircleAlert, Wallet, Loader2, Plus, RefreshCw, Trash2, Target, CalendarClock, Pencil, Ellipsis, Eye, EyeOff, ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePlanning } from "@/components/planning/PlanningProvider";
import { formatMoney } from "@/lib/finance/money";
import { walletTotals } from "@/lib/finance/wallet-totals";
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
  const { overview, balancesDirty, refresh: refreshPlanning } = usePlanning();
  const [hidden, setHidden] = useState(false);
  useEffect(() => { void refreshPlanning(); }, [refreshPlanning]);
  // A successful empty directory has no funds or reservations to aggregate.
  const empty = !loadError && banks.length === 0;
  const summary = empty ? walletTotals(banks, []) : !balancesDirty && overview?.status === "ready" ? walletTotals(banks, overview.data.balances) : null;
  const amount = (value?: string) => hidden ? "••••••" : value === undefined ? "—" : formatMoney(value);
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
        <h1>Wallet overview</h1>
        {(banks.length > 0 || loadError) && <button type="button" {...createIntent} onClick={() => { setNotice(null); setCreating(true); }} className="btn-primary"><Plus size={18} />Create wallet</button>}
      </div>
      {notice && <p role="status" className={`${notice.warning ? "notice-error" : "notice-info"} mb-5`}>{notice.warning ? <CircleAlert size={16} className="shrink-0" /> : <Check size={16} className="shrink-0" />}{notice.message}</p>}
      {!loadError && <section data-ui="portfolio" data-wide={!hidden && summary && Math.max(summary.total.length, summary.available.length, summary.reserved.length) > 10 || undefined} aria-label="Combined wallet balances">
        <div data-ui="portfolio-title">Total balance
          <button type="button" onClick={() => setHidden(v => !v)} aria-label={hidden ? "Show balances" : "Hide balances"}>
            {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        <strong data-ui="portfolio-total" aria-live="polite">{amount(summary?.total)}</strong>
        {summary ? <dl>
          <div><dt>Available</dt><dd>{amount(summary.available)}</dd></div>
          <div><dt>Reserved for goals</dt><dd>{amount(summary.reserved)}</dd></div>
        </dl> : !overview || balancesDirty ? <p role="status">Loading balances…</p> :
          <p role="status">Balances unavailable. <button type="button" onClick={() => { refresh(); void refreshPlanning(true); }}>Retry</button></p>}
      </section>}
      <div data-ui="overview-columns">
        <section data-ui="wallet-section" aria-labelledby="wallets-title">
          <div data-ui="section-heading"><h2 id="wallets-title">My wallets</h2>{!loadError && <span>{banks.length}</span>}</div>
          {loadError ? <div role="alert" data-ui="empty-wallets"><CircleAlert size={28} /><h3>Wallets could not be loaded</h3><p>Check your connection and try again.</p><button type="button" disabled={refreshing} onClick={refresh} className="btn-secondary">{refreshing ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}Try again</button></div>
            : empty ? <div data-ui="first-wallet">
              <span data-ui="empty-wallet-icon"><Wallet size={26} strokeWidth={1.5} /></span>
              <div>
                <h3>Create your first wallet</h3>
                <p>Start with a name like Personal or Family.</p>
                <button type="button" {...createIntent} onClick={() => { setNotice(null); setCreating(true); }} className="btn-primary"><Plus size={18} />Create wallet</button>
              </div>
            </div>
            : <div data-ui="wallet-grid">{banks.map(bank => <article key={bank.id} data-ui="wallet-card">
              <Link href={`/dashboard?bank=${bank.id}`} data-ui="wallet-link" {...walletIntent}>
                <span data-ui="wallet-icon"><Wallet size={24} strokeWidth={1.5} /></span>
                <div data-ui="wallet-identity"><h3>{bank.name}</h3><p><span>Created </span>{createdDate(bank.created_at)}</p></div>
                <span data-ui="wallet-value" data-long={!hidden && (summary?.byId.get(bank.id)?.total.length ?? 0) > 9 || undefined}>{amount(summary?.byId.get(bank.id)?.total)}</span>
                <ChevronRight size={17} aria-hidden="true" />
              </Link>
              <details data-ui="wallet-options" onBlur={e => {
                if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
              }} onKeyDown={e => {
                if (e.key === "Escape") {
                  e.currentTarget.open = false;
                  e.currentTarget.querySelector("summary")?.focus();
                }
              }}>
                <summary aria-label={`Options for ${bank.name}`}><Ellipsis size={20} /></summary>
                <div onMouseDown={event => event.preventDefault()}>
                  <button type="button" {...renameIntent} onClick={() => { setNotice(null); setRenaming(bank); }}><Pencil size={15} />Rename</button>
                  <button type="button" {...deleteIntent} onClick={() => { setNotice(null); setDeleting(bank); }}><Trash2 size={15} />Delete wallet</button>
                </div>
              </details>
            </article>)}</div>}
        </section>
        <aside data-ui="quick-access" aria-labelledby="quick-access-title">
          <div data-ui="section-heading"><h2 id="quick-access-title">Plan ahead</h2></div>
          <Link href="/dashboard/goals" data-ui="shortcut" {...planningIntent} className="card"><Target size={22} strokeWidth={1.5} /><div><h3>Savings goals</h3><p>Track your progress.</p></div><ArrowUpRight size={18} aria-hidden="true" /></Link>
          <Link href="/dashboard/payments" data-ui="shortcut" {...planningIntent} className="card"><CalendarClock size={22} strokeWidth={1.5} /><div><h3>Payment reminders</h3><p>Check upcoming bills.</p></div><ArrowUpRight size={18} aria-hidden="true" /></Link>
        </aside>
      </div>
    </main>
    {creating && <CreateBankDialog ownerAge={ownerAge} onClose={() => setCreating(false)} onCreated={(_bankId, warning) => { setCreating(false); void refreshPlanning(true); setNotice({ message: warning ?? "Wallet created.", warning: Boolean(warning) }); }} />}
    {deleting && <DeleteWalletDialog wallet={deleting} onClose={() => setDeleting(null)} onDeleted={message => { setDeleting(null); setNotice({ message, warning: false }); void refreshPlanning(true); }} />}
    {renaming && <RenameWalletDialog wallet={renaming} onClose={() => setRenaming(null)} onRenamed={message => { setRenaming(null); setNotice({ message, warning: false }); void refreshPlanning(true); }} />}
  </div>;
}
