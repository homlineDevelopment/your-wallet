"use client";

import { useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { KeyRound, Loader2, Trash2 } from "lucide-react";
import { manageUserAccount } from "@/app/admin/account-actions";
import type { AdminFilters, ManagedUser } from "@/lib/admin/types";
import FinanceDialog from "@/components/finance/FinanceDialog";
import AdminDirectory from "./AdminDirectory";
import styles from "./Admin.module.css";

type Selection = { account: ManagedUser; action: "delete" | "reset-password" };
const date = (value: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(value));

function AccountDialog({ selection, onClose, onSaved }: { selection: Selection; onClose: () => void; onSaved: (message: string) => void }) {
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);
  const [error, setError] = useState("");
  const deleting = selection.action === "delete";
  function submit() {
    if (busy.current) return;
    busy.current = true; setError("");
    startTransition(async () => {
      try {
        const result = await manageUserAccount({ userId: selection.account.user_id, action: selection.action, confirmed: true });
        if (result.ok) onSaved(result.message); else setError(result.message);
      } catch (error) { unstable_rethrow(error); setError("Connection interrupted. Refresh and check the account before retrying."); }
      finally { busy.current = false; }
    });
  }
  return <FinanceDialog title={deleting ? "Delete user account?" : "Send password reset email?"} description={deleting ? "This permanently deletes this user's account, wallets and all their records. This cannot be undone." : "The user will receive an email with a secure link to choose a new password."} busy={pending} onClose={onClose}>
    <div className="mb-5 break-words rounded-xl border border-white/10 bg-black/20 p-4"><p className="text-sm font-medium">{selection.account.full_name || selection.account.username || "User"}</p><p className="mt-1 break-all text-xs text-zinc-400">{selection.account.email}</p><p className="mt-2 break-all text-xs text-zinc-400">Phone: {selection.account.phone === undefined ? "Unavailable" : selection.account.phone || "Not provided"}</p></div>
    {error && <p role="alert" className="notice-error mb-4">{error}</p>}
    <div className="flex flex-col-reverse gap-2 sm:flex-row"><button type="button" autoFocus disabled={pending} onClick={onClose} className="btn-secondary flex-1">Cancel</button><button type="button" disabled={pending} onClick={submit} className={deleting ? "inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-50" : "btn-primary flex-1"}>{pending && <Loader2 size={14} className="animate-spin" />}{pending ? "Please wait…" : deleting ? "Delete account" : "Send reset email"}</button></div>
  </FinanceDialog>;
}

export default function AdminUsers({ accounts, filters, actorId }: { accounts: ManagedUser[]; filters: AdminFilters; actorId: string }) {
  const [selected, setSelected] = useState<Selection | null>(null);
  const [notice, setNotice] = useState("");
  const [account, setAccount] = useState<ManagedUser | null>(null);
  function select(target: ManagedUser, action: Selection["action"]) {
    setAccount(null);
    setSelected({ account: target, action });
  }
  return <>
    {notice && <p role="status" className="notice-info mb-4">{notice}</p>}
    <AdminDirectory filters={filters} accounts={accounts} onSelect={row => { setNotice(""); setAccount(row); }} />
    {account && <FinanceDialog title="User details" description={account.full_name || account.username || "Profile not completed"}
      busy={false} onClose={() => setAccount(null)}>
      <dl className={styles.details}>
        <dt>Email</dt><dd>{account.email || "No email"}</dd>
        <dt>Verified</dt><dd>{account.email_verified ? "Yes" : "No"}</dd>
        <dt>Phone</dt><dd>{account.phone === undefined ? "Unavailable" : account.phone || "Not provided"}</dd>
        <dt>Username</dt><dd>{account.username || "Not provided"}</dd>
        <dt>Registered</dt><dd>{date(account.registered_at)}</dd>
        <dt>User ID</dt><dd>{account.user_id}</dd>
      </dl>
      {account.role === "ADMIN" || account.user_id === actorId ? <p className="notice-info">Protected account</p> :
        <div className={styles.actions}>
          <button type="button" disabled={!account.email} onClick={() => select(account, "reset-password")}><KeyRound size={16} />Reset password</button>
          <button type="button" onClick={() => select(account, "delete")}><Trash2 size={16} />Delete account</button>
        </div>}
    </FinanceDialog>}
    {selected && <AccountDialog selection={selected} onClose={() => setSelected(null)}
      onSaved={message => { setSelected(null); setNotice(message); }} />}
  </>;
}
