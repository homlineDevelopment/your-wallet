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
export const requireSession = cache(async () => {
  const supabase = await createClient();
  // Verify the token signature instead of fetching the Auth user over the
  // network on every navigation. This establishes identity only; every caller
  // must also use current account authorization, live RLS or a guarded RPC.
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub || claims.role !== "authenticated" || claims.is_anonymous) redirect("/login");
  const user = { id: claims.sub, email: typeof claims.email === "string" ? claims.email : undefined };
  return { supabase, user };
});

export const requireActiveAccount = cache(async () => {
  const { supabase, user } = await requireSession();
  const access = await readAccountAccess(supabase);
  if (access.status !== "ACTIVE") redirect("/account-unavailable");
  return { supabase, user, role: access.role };
});

/** Only use for reads already protected by live RLS or a guarded USER RPC.
 * Start those reads alongside access verification, but never return their
 * values (or errors) until the current role/status has been authorized.
 */
export async function loadUserPageData<T>(read: (session: Awaited<ReturnType<typeof requireSession>>) => Promise<T>) {
  const started = Date.now();
  const session = await requireSession();
  const verified = Date.now();
  const [account, result] = await Promise.all([
    requireActiveAccount().then(account => {
      if (account.role !== "USER") redirect("/admin/dashboard");
      return account;
    }),
    Promise.resolve().then(() => read(session)).then(
      data => ({ ok: true as const, data }), error => ({ ok: false as const, error })),
  ]);
  const finished = Date.now();
  if (finished - started > 500) console.info("Slow dashboard read", {
    identityMs: verified - started, accessAndDataMs: finished - verified,
  });
  if (!result.ok) throw result.error;
  return { ...account, data: result.data };
}

/** Invoke inside every administrative page and operation before privileged work. */
export async function requireAdmin() {
  const context = await requireActiveAccount();
  if (context.role !== "ADMIN") redirect("/dashboard");
  return context;
}
