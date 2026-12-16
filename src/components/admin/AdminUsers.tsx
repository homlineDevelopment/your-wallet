"use client";

import { useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { KeyRound, Loader2, Search, Trash2 } from "lucide-react";
import { manageUserAccount } from "@/app/admin/account-actions";
import type { AdminFilters, ManagedUser } from "@/lib/admin/types";
import FinanceDialog from "@/components/finance/FinanceDialog";
import AdminPagination from "./AdminPagination";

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
    <div className="flex flex-col-reverse gap-2 sm:flex-row"><button type="button" autoFocus disabled={pending} onClick={onClose} className="btn-secondary flex-1">Cancel</button><button type="button" disabled={pending} onClick={submit} className={deleting ? "inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-50" : "btn-primary flex-1"}>{pending && <Loader2 size={14} className="animate-spin" />}{pending ? "Please wait?" : deleting ? "Delete account" : "Send reset email"}</button></div>
  </FinanceDialog>;
}

export default function AdminUsers({ accounts, filters, actorId }: { accounts: ManagedUser[]; filters: AdminFilters; actorId: string }) {
  const [selected, setSelected] = useState<Selection | null>(null);
  const [notice, setNotice] = useState("");
  const total = accounts[0]?.total_count;
  const hasNext = filters.page < 5001 && total !== undefined && filters.page * 20 < total;
  function select(account: ManagedUser, action: Selection["action"]) { setNotice(""); setSelected({ account, action }); }
  return <div>
    <form action="/admin/dashboard" method="get" className="mb-5 flex gap-3"><div className="relative min-w-0 flex-1"><label className="sr-only" htmlFor="admin-search">Search users by name or email</label><Search size={16} className="pointer-events-none absolute top-3.5 left-3 text-zinc-500" /><input id="admin-search" name="q" defaultValue={filters.search} maxLength={100} placeholder="Search name or email" className="app-input min-h-11 w-full rounded-xl border border-white/10 bg-black/15 pr-3 pl-9 text-xs text-zinc-200" /></div><button type="submit" className="btn-secondary">Search</button></form>
    {notice && <p role="status" className="notice-info mb-4">{notice}</p>}
    <section className="overflow-hidden rounded-2xl border border-white/10">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4"><h2 className="text-sm font-medium">User details</h2>{total !== undefined && <p className="text-xs text-zinc-400">{total.toLocaleString("en-IN")} results</p>}</div>
      {accounts.length === 0 ? <div className="p-10 text-center"><p className="text-sm">No users found</p><a href="/admin/dashboard" className="auth-link mt-3 inline-block text-xs">Clear search</a></div> : <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-xs"><caption className="sr-only">User identity and account details</caption><thead className="text-[10px] uppercase tracking-wider text-zinc-400"><tr>{["User", "Account", "Registered", "Actions"].map(label => <th key={label} className="px-5 py-4 font-medium">{label}</th>)}</tr></thead><tbody>{accounts.map(account => <tr key={account.user_id} className="border-t border-white/5 align-top">
        <td className="max-w-72 px-5 py-5"><p className="break-words text-sm font-medium">{account.full_name || "Profile not completed"}</p><p className="mt-1 break-all text-zinc-400">{account.email || "No email"}</p><p className="mt-2 break-all text-zinc-400">Phone: {account.phone === undefined ? "Unavailable" : account.phone || "Not provided"}</p><p className="mt-2 break-all text-[10px] text-zinc-500">ID: {account.user_id}</p></td>
        <td className="px-5 py-5"><p>{account.role === "ADMIN" ? "Administrator" : "User"}</p><p className="mt-2 text-zinc-400">{account.status === "ACTIVE" ? "Active" : "Suspended"}</p></td>
        <td className="whitespace-nowrap px-5 py-5 text-zinc-400">{date(account.registered_at)}</td>
        <td className="px-5 py-3">{account.role === "ADMIN" || account.user_id === actorId ? <span className="inline-block py-3 text-[11px] text-zinc-500">Protected account</span> : <div className="flex flex-col items-start"><button type="button" disabled={!account.email} onClick={() => select(account, "reset-password")} className="inline-flex min-h-11 items-center gap-2 text-xs text-emerald-300 hover:text-emerald-200 disabled:opacity-50"><KeyRound size={14} />Reset password</button><button type="button" onClick={() => select(account, "delete")} className="inline-flex min-h-11 items-center gap-2 text-xs text-rose-300 hover:text-rose-200"><Trash2 size={14} />Delete account</button></div>}</td>
      </tr>)}</tbody></table></div>}
    </section>
    <AdminPagination page={filters.page} hasNext={hasNext} href={`/admin/dashboard?q=${encodeURIComponent(filters.search)}`} />
    {selected && <AccountDialog selection={selected} onClose={() => setSelected(null)} onSaved={message => { setSelected(null); setNotice(message); }} />}
  </div>;
}
