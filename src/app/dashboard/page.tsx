import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loadUserPageData } from "@/lib/auth/roles";
import { ensureProfile } from "@/lib/auth/profile";
import { indianToday } from "@/lib/finance/money";
import { ageAt, estimatedBirthDate } from "@/lib/finance/report";
import { validUuid } from "@/lib/finance/validation";
import { loadWalletRows, snapshotFromRows } from "@/lib/finance/data";
import MyBanks from "@/components/banks/MyBanks";
import BankHeader from "@/components/banks/BankHeader";
import BankWorkspace from "@/components/finance/BankWorkspace";

export const metadata: Metadata = { title: "My Wallets — Pockwall" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ bank?: string; page?: string; tab?: string }> }) {
  const params = await searchParams;
  // Fetch history alongside metadata under owner RLS. Only render it for an active wallet.
  const { supabase, user, data: [profile, selection, history] } = await loadUserPageData(async ({ supabase, user }) => Promise.all([
    supabase.from("profiles")
      .select("full_name, username, age_at_reference, age_reference_date").eq("user_id", user.id).maybeSingle(),
    (async () => {
      if (params.bank !== undefined) {
        const bank = validUuid(params.bank) ? await supabase.from("banks").select("id, name, created_at")
          .eq("id", params.bank).eq("user_id", user.id).is("archived_at", null).maybeSingle() : null;
        return { bank, banks: null };
      }
      const banks = await supabase.from("banks").select("id, name, created_at")
        .eq("user_id", user.id).is("archived_at", null).order("created_at", { ascending: false }).order("id");
      return { bank: null, banks };
    })(),
    params.bank && validUuid(params.bank)
      ? loadWalletRows(supabase, user.id, params.bank).catch(() => null)
      : null,
  ] as const));
  if (profile.error) throw new Error("Unable to load your profile. Please retry.");
  if (!profile.data) {
    // Only interrupted/new setups need an Auth user lookup and profile write.
    // Existing accounts go directly from the protected reads to their wallets.
    const identity = await supabase.auth.getUser();
    if (identity.error || !identity.data.user || identity.data.user.id !== user.id) redirect("/login");
    if (!await ensureProfile(supabase, identity.data.user)) redirect("/auth/complete-profile");
    redirect("/dashboard");
  }
  const today = indianToday();
  const ageReference = { age: profile.data.age_at_reference, date: profile.data.age_reference_date };
  const estimatedBirthday = estimatedBirthDate(ageReference);
  if (params.bank !== undefined) {
    const bank = selection.bank;
    if (!bank || bank.error || !bank.data) return <div className="min-h-dvh"><BankHeader username={user.email ?? ""} /><main id="dashboard-content" tabIndex={-1} className="mx-auto max-w-5xl px-4 py-12 sm:px-6"><h1 className="text-xl font-semibold">Wallet unavailable</h1><p className="mt-3 text-sm text-zinc-400">This wallet could not be opened. Return to your wallets and try again.</p><Link href="/dashboard" className="btn-secondary mt-6">My Wallets</Link></main></div>;
    const requestedPage = typeof params.page === "string" && /^\d{1,8}$/.test(params.page) ? Number(params.page) : 1;
    let snapshot = null;
    try { if (history) snapshot = snapshotFromRows(history, requestedPage, today, ageReference); }
    catch { /* The UI displays an error instead of misleading partial/zero totals. */ }
    return <BankWorkspace key={bank.data.id} bank={bank.data} username={user.email ?? ""} snapshot={snapshot} today={today} />;
  }
  const banks = selection.banks;
  return <MyBanks banks={banks?.data ?? []} fullName={profile.data.full_name} username={user.email ?? ""}
    ownerAge={estimatedBirthday ? ageAt(today, estimatedBirthday) : null} loadError={!banks || Boolean(banks.error)} />;
}
