"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveAccount, requireSession } from "@/lib/auth/roles";
import { planningFailure } from "@/lib/planning/data";
import { validatePlanning } from "@/lib/planning/validation";
import { validUuid } from "@/lib/finance/validation";
import type { Expense, PlanningMutation } from "@/lib/planning/types";

async function account() {
  const context = await requireActiveAccount();
  if (context.role !== "USER") redirect("/admin/dashboard");
  return context;
}
export async function mutatePlanning(input: PlanningMutation) {
  const invalid = validatePlanning(input);
  if (invalid) return { ok: false, message: invalid };
  // Every mutation RPC derives its owner through private.planning_owner(),
  // checking current USER role, verification and suspension in that transaction.
  const { supabase } = await requireSession();
  let rpc: string;
  let args: Record<string, unknown>;
  switch (input.kind) {
    case "goal-save": rpc = input.reminder === undefined ? "save_savings_goal" : "save_savings_goal_v2"; args = { p_id: input.id, p_bank_id: input.bankId, p_name: input.name.trim(), p_description: input.description.trim(), p_target: input.amount, p_date: input.date, p_initial: input.initial, p_version: input.version ?? null, ...(input.reminder === undefined ? {} : { p_reminder: input.reminder }) }; break;
    case "goal-allocation": rpc = "allocate_savings"; args = { p_goal_id: input.id, p_request_id: input.requestId, p_amount: input.amount, p_withdraw: input.withdraw }; break;
    case "goal-use": rpc = "use_savings"; args = { p_goal_id: input.id, p_request_id: input.requestId, p_amount: input.amount, p_date: input.date, p_activity: input.activity.trim() }; break;
    case "goal-cancel": rpc = "cancel_savings_goal"; args = { p_id: input.id, p_version: input.version }; break;
    case "payment-save": rpc = "save_recurring_payment"; args = { p_id: input.id, p_bank_id: input.bankId, p_name: input.name.trim(), p_description: input.description.trim(), p_amount: input.amount, p_frequency: input.frequency, p_date: input.date, p_reminder: input.reminder, p_version: input.version ?? null }; break;
    case "payment-status": rpc = "set_recurring_status"; args = { p_id: input.id, p_status: input.status, p_version: input.version, p_resume_date: input.resumeDate ?? null }; break;
    case "payment-pay": rpc = "record_recurring_payment"; args = { p_occurrence_id: input.id, p_request_id: input.requestId, p_amount: input.amount, p_date: input.date, p_existing_expense: input.existingExpense || null }; break;
  }
  try {
    const result = await supabase.rpc(rpc, args);
    if (result.error) {
      const setup = planningFailure(result.error);
      if (setup.status === "setup") return { ok: false, message: setup.message };
      const text = result.error.message ?? "";
      const allowed = ["Insufficient available balance", "Withdrawal exceeds saved amount", "Purchase exceeds saved amount", "Goal unavailable or already used", "Release reserved savings", "Goal changed", "Schedule changed", "Payment already recorded", "Request ID already used", "Select a matching expense", "Linked payment", "Wallet unavailable", "Occurrence cancelled"];
      return { ok: false, message: allowed.some(s => text.startsWith(s)) ? text : "This change could not be saved. Refresh, check the wallet balance and try again." };
    }
  } catch { return { ok: false, message: "Connection interrupted. Retry the same submission to avoid duplicate records." }; }
  // Invalidate only the affected screens, not every dashboard layout/subtree.
  revalidatePath(input.kind.startsWith("goal-") ? "/dashboard/goals" : "/dashboard/payments");
  revalidatePath("/dashboard/notifications");
  if (input.kind.startsWith("goal-") || input.kind === "payment-pay") revalidatePath("/dashboard");
  return { ok: true, message: input.kind === "goal-use" ? "Purchase recorded once. Your wallet balance and reserved savings are updated." : input.kind === "payment-pay" ? "Payment recorded. Your wallet and reminders are updated." : "Changes saved." };
}
export async function readNotifications(id?: string, all = false) {
  if ((!all && !validUuid(id)) || typeof all !== "boolean") return { ok: false as const };
  const { supabase, user } = await requireSession();
  const r = await supabase.rpc("read_planning_notifications", { p_id: id ?? null, p_all: all });
  if (r.error) return { ok: false as const };
  // Reading a notification doesn't require recalculating every wallet balance
  // or reconciling all recurring schedules again.
  const count = await supabase.from("notifications").select("id", { count: "exact", head: true })
    .eq("user_id", user.id).is("read_at", null);
  if (count.error || count.count === null) return { ok: false as const };
  return { ok: true as const, unread: count.count };
}
export async function findMatchingExpenses(bankId: string, amount: string, date: string): Promise<{ expenses: Expense[]; message?: string }> {
  const { validPlanningAmount, validPlanningDate } = await import("@/lib/planning/validation");
  if (!validUuid(bankId) || !validPlanningAmount(amount) || !validPlanningDate(date)) return { expenses: [], message: "Enter a valid amount and date first." };
  const { supabase, user } = await account();
  const r = await supabase.from("transactions").select("transaction_id, activity, amount::text, transaction_date")
    .eq("user_id", user.id).eq("bank_id", bankId).eq("transaction_type", "Expense").eq("amount", amount).eq("transaction_date", date).is("deleted_at", null).order("created_at", { ascending: false }).limit(100);
  if (r.error) return { expenses: [], message: "Matching expenses could not be loaded." };
  if (!r.data?.length) return { expenses: [] };
  const linked = await supabase.from("payment_occurrences").select("expense_transaction_id").eq("user_id", user.id)
    .in("expense_transaction_id", r.data.map(e => e.transaction_id));
  if (linked.error) return { expenses: [], message: "Payment links could not be checked. Retry before selecting an expense." };
  const ids = new Set(linked.data?.map(p => p.expense_transaction_id));
  return { expenses: r.data.filter(e => !ids.has(e.transaction_id)) };
}
