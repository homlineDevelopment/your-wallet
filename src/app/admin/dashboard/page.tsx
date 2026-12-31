import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/roles";
import { allowAuth } from "@/lib/auth/rate-limit";
import { loadAdminTotals, loadUsers, loadWalletActivity } from "@/lib/admin/data";
import type { AdminFilters, AdminSection } from "@/lib/admin/types";
import AdminShell from "@/components/admin/AdminShell";
import AdminUsers from "@/components/admin/AdminUsers";
import AdminSettings from "@/components/admin/AdminSettings";
import AdminRefresh from "@/components/admin/AdminRefresh";
import { AccountTotals } from "@/components/admin/AdminDirectory";
import AdminWalletActivity from "@/components/admin/AdminWalletActivity";
import styles from "@/components/admin/Admin.module.css";

export const metadata: Metadata = { title: "Administration — Pockwall", robots: { index: false, follow: false } };

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, user } = await requireAdmin();
  const params = await searchParams;
  const scalar = (name: string) => typeof params[name] === "string" ? params[name] as string : "";
  const tab = scalar("tab");
  const section: AdminSection = tab === "settings" || tab === "activity" ? tab : "users";
  const status = scalar("status");
  const requestedPage = scalar("page");
  const filters: AdminFilters = {
    search: scalar("q").trim().slice(0, 100),
    status: status === "ACTIVE" || status === "SUSPENDED" ? status : "",
    role: "",
    page: /^\d{1,5}$/.test(requestedPage) ? Math.max(1, Math.min(5001, Number(requestedPage))) : 1,
  };

  async function content() {
    if (!await allowAuth("admin-read", user.id)) throw Error("Rate limit");
    if (section === "settings") {
      const profile = await supabase.from("profiles").select("full_name, username").eq("user_id", user.id).maybeSingle();
      if (profile.error) throw Error("Profile unavailable");
      return <AdminSettings settings={{ fullName: profile.data?.full_name ?? "", username: profile.data?.username ?? "", email: user.email ?? "" }} />;
    }
    const key = JSON.stringify(filters);
    if (section === "activity") {
      const rows = await loadWalletActivity(supabase, filters);
      if (!rows) return <div className={styles.empty} role="status"><h2>Wallet summary unavailable</h2>
        <p>This database needs the admin wallet activity migration before it can show balances.</p><AdminRefresh /></div>;
      return <AdminWalletActivity key={key} filters={filters} activity={rows} />;
    }
    const [accounts, totals] = await Promise.all([loadUsers(supabase, filters), loadAdminTotals(supabase).catch(() => null)]);
    return <>
      <AccountTotals totals={totals} />
      <AdminUsers key={key} accounts={accounts} filters={filters} actorId={user.id} />
    </>;
  }

  const panel = content().catch(() => <section role="alert" className={styles.empty}>
    <h2>Couldn’t load this section</h2><p>Check your connection or try again shortly.</p><AdminRefresh label="Try again" />
  </section>);
  return <AdminShell email={user.email ?? ""} section={section}>
    <Suspense key={JSON.stringify([section, filters])} fallback={<div className={styles.empty} role="status">Loading {section === "users" ? "users" : section}…</div>}>
      {panel}
    </Suspense>
  </AdminShell>;
}
