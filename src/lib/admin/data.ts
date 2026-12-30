import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdminEvent, AdminFilters, GrowthMonth, ManagedUser, Overview, WalletActivity } from "./types";

export const ADMIN_PAGE_SIZE = 20;
function count(value: unknown): number {
  const parsed = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof parsed !== "number" || !Number.isSafeInteger(parsed) || parsed < 0) throw Error("Invalid platform count");
  return parsed;
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid administrative response");
  return value as Record<string, unknown>;
}
function text(value: unknown): string {
  if (typeof value !== "string") throw Error("Invalid administrative response");
  return value;
}
const optionalText = (value: unknown) => value === null ? null : text(value);
function rows(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw Error("Invalid administrative response");
  return value.map(object);
}
export async function loadOverview(client: SupabaseClient): Promise<{ overview: Overview; growth: GrowthMonth[] }> {
  const [totals, months] = await Promise.all([client.rpc("admin_platform_overview"), client.rpc("admin_registration_growth")]);
  if (totals.error || months.error) throw Error("Administrative statistics unavailable");
  const overview = parseOverview(totals.data);
  return { overview, growth: rows(months.data).map(row => ({ month: text(row.month), registrations: count(row.registrations) })) };
}

export async function loadAdminTotals(client: SupabaseClient) {
  const result = await client.rpc("admin_platform_overview");
  if (result.error) throw Error("Account totals unavailable");
  return parseOverview(result.data);
}

function parseOverview(data: unknown): Overview {
  const raw = object(data);
  // Explicit output allowlist: no arbitrary database object is sent to the UI.
  return { total_registered_users: count(raw.total_registered_users), active_users: count(raw.active_users),
    suspended_users: count(raw.suspended_users), total_banks: count(raw.total_banks), total_transactions: count(raw.total_transactions) };
}
export async function loadUsers(client: SupabaseClient, filters: AdminFilters): Promise<ManagedUser[]> {
  const args = { p_search: filters.search, p_status: filters.status || null,
    p_role: filters.role || null, p_limit: ADMIN_PAGE_SIZE, p_offset: (filters.page - 1) * ADMIN_PAGE_SIZE };
  let result = await client.rpc("admin_list_users_with_phone", args);
  // Keep the directory available while the manual migration is pending.
  if (result.error?.code === "PGRST202") result = await client.rpc("admin_list_users", args);
  if (result.error) throw Error("Account directory unavailable");
  return rows(result.data).map(row => {
    if ((row.role !== "USER" && row.role !== "ADMIN") || (row.status !== "ACTIVE" && row.status !== "SUSPENDED") || typeof row.email_verified !== "boolean") throw Error("Invalid account state");
    return { user_id: text(row.user_id), full_name: optionalText(row.full_name), username: optionalText(row.username), email: optionalText(row.email), phone: row.phone === undefined ? undefined : optionalText(row.phone),
      role: row.role, status: row.status, registered_at: text(row.registered_at), email_verified: row.email_verified, total_count: count(row.total_count) };
  });
}
export async function loadActivity(client: SupabaseClient, page: number): Promise<{ events: AdminEvent[]; hasNext: boolean }> {
  // One extra row determines whether Next exists without an unbounded audit read.
  const result = await client.rpc("admin_activity_history", { p_limit: ADMIN_PAGE_SIZE + 1, p_offset: (page - 1) * ADMIN_PAGE_SIZE });
  if (result.error) throw Error("Administrative history unavailable");
  const events = rows(result.data).map<AdminEvent>(row => {
    if ((row.actor_source !== "APP" && row.actor_source !== "SQL") || (row.action !== "ROLE_CHANGED" && row.action !== "STATUS_CHANGED")) throw Error("Invalid audit entry");
    return { id: text(row.id), actor_user_id: optionalText(row.actor_user_id), actor_source: row.actor_source,
      target_user_id: text(row.target_user_id), action: row.action, previous_value: text(row.previous_value), new_value: text(row.new_value), reason: text(row.reason), created_at: text(row.created_at) };
  });
  return { events: events.slice(0, ADMIN_PAGE_SIZE), hasNext: events.length > ADMIN_PAGE_SIZE };
}

export async function loadWalletActivity(client: SupabaseClient, filters: AdminFilters): Promise<WalletActivity[] | null> {
  const result = await client.rpc("admin_wallet_activity", {
    p_search: filters.search, p_status: filters.status || null,
    p_limit: ADMIN_PAGE_SIZE, p_offset: (filters.page - 1) * ADMIN_PAGE_SIZE,
  });
  if (result.error?.code === "PGRST202") return null;
  if (result.error) throw Error("Wallet activity unavailable");
  return rows(result.data).map(row => {
    const balance = text(row.balance);
    if (!/^-?\d+(\.\d{1,2})?$/.test(balance) || (row.status !== "ACTIVE" && row.status !== "SUSPENDED")) {
      throw Error("Invalid wallet activity");
    }
    return {
      user_id: text(row.user_id), full_name: optionalText(row.full_name), email: optionalText(row.email),
      status: row.status, total_count: count(row.total_count), wallet_count: count(row.wallet_count),
      transaction_count: count(row.transaction_count), balance,
    };
  });
}
