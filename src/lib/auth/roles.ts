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
  // Verify the token signature instead of fetching the Auth user over the
  // network on every navigation. The database RPC below independently checks
  // the current Auth row, email verification, anonymity, role and suspension.
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub || claims.role !== "authenticated" || claims.is_anonymous) redirect("/login");
  const access = await readAccountAccess(supabase);
  if (access.status !== "ACTIVE") redirect("/account-unavailable");
  const user = { id: claims.sub, email: typeof claims.email === "string" ? claims.email : undefined };
  return { supabase, user, role: access.role };
});

/** Invoke inside every administrative page and operation before privileged work. */
export async function requireAdmin() {
  const context = await requireActiveAccount();
  if (context.role !== "ADMIN") redirect("/dashboard");
  return context;
}
