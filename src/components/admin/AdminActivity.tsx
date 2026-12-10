import { ArrowRight, History } from "lucide-react";
import type { AdminEvent } from "@/lib/admin/types";
import AdminPagination from "./AdminPagination";

const date = (value: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(value));

export default function AdminActivity({ events, page, hasNext }: { events: AdminEvent[]; page: number; hasNext: boolean }) {
  return <div>
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/25">
      <div className="border-b border-white/10 px-5 py-4"><h2 className="text-xs font-medium text-zinc-300">Administrative history</h2><p className="mt-1.5 text-[11px] text-zinc-600">Role and account-status changes · India time · Read only</p></div>
      {events.length === 0 ? <div role="status" className="px-6 py-12 text-center"><History size={24} className="mx-auto mb-4 text-zinc-600" /><p className="text-sm text-zinc-300">No changes recorded on this page</p><p className="mt-2 text-xs text-zinc-500">New role and status changes appear here after the migration is applied.</p></div>
        : <ol className="divide-y divide-white/5">{events.map(event => <li key={event.id} className="px-5 py-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-medium text-zinc-200">{event.action === "ROLE_CHANGED" ? "Role changed" : "Account status changed"}</p><time dateTime={event.created_at} className="text-[10px] text-zinc-600">{date(event.created_at)}</time></div>
          <p className="mt-3 inline-flex items-center gap-2 rounded-lg border border-white/10 px-2.5 py-1.5 font-mono text-[10px] text-zinc-400">{event.previous_value}<ArrowRight size={11} />{event.new_value}</p>
          <p className="mt-3 break-words text-xs leading-relaxed text-zinc-400">{event.reason}</p>
          <dl className="mt-4 grid gap-2 text-[10px] text-zinc-600 sm:grid-cols-2"><div><dt className="mb-1 text-zinc-500">Account UID</dt><dd className="break-all font-mono">{event.target_user_id}</dd></div><div><dt className="mb-1 text-zinc-500">Changed by</dt><dd className="break-all font-mono">{event.actor_source === "SQL" ? "Trusted SQL operation" : event.actor_user_id}</dd></div></dl>
        </li>)}</ol>}
    </section>
    <AdminPagination page={page} hasNext={hasNext && page < 5001} href="/admin/dashboard?tab=activity" />
  </div>;
}
