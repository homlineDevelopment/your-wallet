import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fromPaise, toPaise } from "@/lib/finance/money";
import type { Overview, PlanningData, LoadResult, Notice } from "./types";

const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid planning response");
  return value as Record<string, unknown>;
};
const string = (v: unknown) => { if (typeof v !== "string") throw Error("Invalid planning value"); return v; };
const nullable = (v: unknown) => v === null ? null : string(v);
const money = (v: unknown) => fromPaise(toPaise(string(v)));
function rows(v: unknown) { if (!Array.isArray(v)) throw Error("Invalid planning records"); return v.map(record); }
function choice<T extends string | number>(v: unknown, choices: readonly T[]): T { if (!choices.includes(v as T)) throw Error("Invalid planning state"); return v as T; }
function notice(n: Record<string, unknown>): Notice {
  return { id: string(n.id), kind: choice(n.kind, ['UPCOMING','DUE','OVERDUE','GOAL_COMPLETED','GOAL_UPCOMING','GOAL_DUE','GOAL_OVERDUE']), title: string(n.title), body: string(n.body), goal_id: nullable(n.goal_id), occurrence_id: nullable(n.occurrence_id), read_at: nullable(n.read_at), created_at: string(n.created_at) };
}
export function parseOverview(value: unknown): Overview {
  const v = record(value);
  if (!Number.isSafeInteger(v.unread) || Number(v.unread) < 0) throw Error("Invalid notification count");
  return { ...(v.savings_enhancements === true ? { savingsFeatures: true } : {}), unread: Number(v.unread), notifications: rows(v.notifications).map(notice), balances: rows(v.balances).map(b => ({ bank_id: string(b.bank_id), name: string(b.name), total: money(b.total), reserved: money(b.reserved), available: money(b.available) })) };
}
export function parsePlanning(value: unknown): PlanningData {
  const v = record(value);
  return { ...parseOverview(v), goals: rows(v.goals).map(g => ({ id: string(g.id), bank_id: string(g.bank_id), name: string(g.name), description: string(g.description), target_amount: money(g.target_amount), saved_amount: money(g.saved_amount), target_date: string(g.target_date), status: choice(g.status, ['ACTIVE','COMPLETED','CANCELLED','USED']), reminder_days: g.reminder_days == null ? null : choice(Number(g.reminder_days), [0,1,3,7]), updated_at: string(g.updated_at) })),
    allocations: rows(v.allocations).map(a => ({ id: string(a.id), goal_id: string(a.goal_id), amount: money(a.amount), kind: choice(a.kind, ['CONTRIBUTION','WITHDRAWAL','RELEASE','PURCHASE']), created_at: string(a.created_at) })),
    payments: rows(v.payments).map(p => ({ id: string(p.id), bank_id: string(p.bank_id), name: string(p.name), description: string(p.description), amount: money(p.amount), frequency: choice(p.frequency, ['WEEKLY','MONTHLY','QUARTERLY','YEARLY']), next_date: nullable(p.next_date), reminder_days: Number(p.reminder_days), status: choice(p.status, ['ACTIVE','PAUSED','CANCELLED']), updated_at: string(p.updated_at) })),
    occurrences: rows(v.occurrences).map(p => ({ id: string(p.id), bank_id: string(p.bank_id), payment_id: string(p.payment_id), due_date: string(p.due_date), amount: money(p.amount), status: choice(p.status, ['PENDING','PAID','CANCELLED']), paid_amount: p.paid_amount === null ? null : money(p.paid_amount), paid_date: nullable(p.paid_date), expense_transaction_id: nullable(p.expense_transaction_id) })) };
}
export function planningFailure(error: { code?: string } | null): LoadResult<never> {
  return error && ['PGRST202','PGRST205','42883','42P01'].includes(error.code ?? '')
    ? { status: "setup", message: "Savings and payment reminders are not available yet. Please ask the site owner to finish setting them up." }
    : { status: "error", message: "Your planning records could not be loaded. Please retry. Existing wallet records are unaffected." };
}
export async function loadPlanning(client: SupabaseClient, section?: "goals" | "payments"): Promise<LoadResult<PlanningData>> {
  try {
    const r = await client.rpc("planning_data");
    if (r.error) return planningFailure(r.error);
    // Skip parsing and converting unrelated history before sending the selected module.
    const raw = record(r.data);
    const selected = section === "goals" ? { ...raw, payments: [], occurrences: [] }
      : section === "payments" ? { ...raw, goals: [], allocations: [] } : raw;
    return { status: "ready", data: parsePlanning(selected) };
  }
  catch { return planningFailure(null); }
}
export async function loadOverview(client: SupabaseClient): Promise<LoadResult<Overview>> {
  try { const r = await client.rpc("planning_overview"); if (r.error) return planningFailure(r.error); return { status: "ready", data: parseOverview(r.data) }; }
  catch { return planningFailure(null); }
}
export { notice as parseNotice };
