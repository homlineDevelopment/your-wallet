import type { Metadata } from "next";
import { Users } from "lucide-react";
import { requireAdmin } from "@/lib/auth/roles";
import { allowAuth } from "@/lib/auth/rate-limit";
import { loadUsers } from "@/lib/admin/data";
import type { AdminFilters, ManagedUser } from "@/lib/admin/types";
import AdminShell from "@/components/admin/AdminShell";
import AdminUsers from "@/components/admin/AdminUsers";
import AdminRefresh from "@/components/admin/AdminRefresh";

export const metadata: Metadata = { title: "Users ? Your Wallet" };

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, user } = await requireAdmin();
  const params = await searchParams;
  const scalar = (name: string) => typeof params[name] === "string" ? params[name] as string : "";
  const requestedPage = scalar("page");
  const page = /^\d{1,5}$/.test(requestedPage) ? Math.max(1, Math.min(5001, Number(requestedPage))) : 1;
  const filters: AdminFilters = { search: scalar("q").trim().slice(0, 100), status: "", role: "", page };
  let accounts: ManagedUser[] = [], total: number | null = null, failed = false;
  try {
    if (!await allowAuth("admin-read", user.id)) throw Error("Rate limit");
    const [users, count] = await Promise.all([loadUsers(supabase, filters), supabase.rpc("admin_user_count")]);
    if (count.error || count.data === null) throw Error("Count unavailable");
    const parsed = Number(count.data);
    if (!Number.isSafeInteger(parsed) || parsed < 0) throw Error("Invalid count");
    accounts = users; total = parsed;
  } catch { failed = true; }
  return <AdminShell email={user.email ?? ""}>
    <div className="mb-7 flex flex-wrap items-start justify-between gap-4"><div><p className="mb-2 text-[10px] uppercase tracking-[0.2em] text-zinc-500">Your Wallet ? Administration</p><h1 className="text-3xl font-semibold tracking-tight">Users</h1><p className="mt-2 text-sm text-zinc-400">View account details and manage user accounts.</p></div><AdminRefresh /></div>
    <section aria-label="Total users" className="mb-6 flex items-center gap-4 rounded-2xl border border-white/10 p-6"><span className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-400/10 text-emerald-400"><Users size={22} /></span><div><p className="text-xs text-zinc-400">Total users</p><p className="mt-1 text-3xl font-semibold tabular-nums">{total === null ? "Unavailable" : total.toLocaleString("en-IN")}</p></div></section>
    {failed ? <section role="alert" className="rounded-2xl border border-rose-500/20 p-7"><h2 className="text-sm font-medium">Users could not be loaded</h2><p className="mt-2 text-xs text-zinc-400">Try again shortly.</p><div className="mt-5"><AdminRefresh label="Try again" /></div></section>
      : <AdminUsers key={`${filters.search}:${page}`} accounts={accounts} filters={filters} actorId={user.id} />}
  </AdminShell>;
}
