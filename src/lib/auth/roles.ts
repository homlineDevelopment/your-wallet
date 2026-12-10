import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type AccountRole = "USER" | "ADMIN";
export type AccountAccess = { role: AccountRole; status: "ACTIVE" | "SUSPENDED" };

/** Read the authoritative row with the caller's RLS-protected client.
 * Never authorize from user_metadata, form fields, or a cached JWT role claim.
 */
export async function readAccountAccess(supabase: Awaited<ReturnType<typeof createClient>>): Promise<AccountAccess> {
  // No UID argument: the SQL function derives the caller from auth.uid().
  const { data, error } = await supabase.rpc("current_account_access").maybeSingle<AccountAccess>();
  if (error || !data || (data.role !== "USER" && data.role !== "ADMIN")
    || (data.status !== "ACTIVE" && data.status !== "SUSPENDED")) {
    throw new Error("Unable to verify account permissions. Please try again.");
  }
  return { role: data.role, status: data.status };
}

// React cache deduplicates layout/page checks only within this server render.
// No shared data cache or JWT role/status claims are used for authorization.
export const requireActiveAccount = cache(async () => {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user?.email_confirmed_at || user.is_anonymous) redirect("/login");
  const access = await readAccountAccess(supabase);
  if (access.status !== "ACTIVE") redirect("/account-unavailable");
  return { supabase, user, role: access.role };
});

/** Invoke inside every administrative page and operation before privileged work. */
export async function requireAdmin() {
  const context = await requireActiveAccount();
  if (context.role !== "ADMIN") redirect("/dashboard");
  return context;
}
