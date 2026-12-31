import Link from "next/link";
import BankHeader from "@/components/banks/BankHeader";
import { loadUserPageData } from "@/lib/auth/roles";
import { loadPlanning } from "@/lib/planning/data";
import PlanningWorkspace from "./PlanningWorkspace";

export default async function PlanningPage({ module }: { module: "goals" | "payments" }) {
  const { user, data: result } = await loadUserPageData(({ supabase }) => loadPlanning(supabase));
  // The RPC serves both modules. Send only records this screen and its dialogs use.
  if (result.status === "ready") {
    result.data = module === "goals"
      ? { ...result.data, payments: [], occurrences: [] }
      : { ...result.data, goals: [], allocations: [] };
  }
  return <div className="min-h-dvh"><BankHeader username={user.email ?? ""} /><main id="dashboard-content" tabIndex={-1} className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
    {result.status === "ready" ? <PlanningWorkspace module={module} data={result.data} /> : <section role="alert" className="rounded-2xl border border-white/10 p-6 sm:p-8">
      <h1 className="text-2xl font-semibold">{module === "goals" ? "Savings Goals" : "Payment Reminders"}</h1>
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-400">{result.message}</p>
      <Link href={module === "goals" ? "/dashboard/goals" : "/dashboard/payments"} className="btn-secondary mt-5">Retry</Link><Link href="/dashboard" className="ml-4 text-xs text-emerald-300">Return to wallets</Link>
    </section>}
  </main></div>;
}
