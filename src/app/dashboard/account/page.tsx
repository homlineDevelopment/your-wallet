import { redirect } from "next/navigation";
import { requireActiveAccount } from "@/lib/auth/roles";
import BankHeader from "@/components/banks/BankHeader";
import PhoneSettings from "@/components/auth/PhoneSettings";

export const metadata = { title: "Account — Your Wallet" };
export default async function AccountPage() {
  const { supabase, user, role } = await requireActiveAccount();
  if (role !== "USER") redirect("/admin/dashboard");
  const result = await supabase.rpc("my_phone_login");
  return <div className="min-h-dvh"><BankHeader username={user.email ?? ""} /><main id="dashboard-content" tabIndex={-1} className="mx-auto max-w-5xl px-4 py-8 sm:px-6"><h1 className="text-3xl font-semibold">Account</h1><p className="mt-3 text-xs text-zinc-400">Email: {user.email}</p><section className="mt-6 max-w-lg rounded-2xl border border-white/10 p-5 sm:p-6"><h2 className="mb-3 text-lg font-semibold">Phone sign-in</h2>{result.error ? <p role="alert" className="text-sm text-zinc-400">Phone sign-in is being set up. Your email and password still work.</p> : <PhoneSettings phone={typeof result.data === "string" ? result.data : ""} />}</section></main></div>;
}
