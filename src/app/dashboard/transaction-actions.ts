"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { indianToday, toPaise } from "@/lib/finance/money";
import { validateTransaction, validUuid, validVersion } from "@/lib/finance/validation";
import type { MutationResult, TransactionInput } from "@/lib/finance/types";

// Every action independently verifies the session and bank through the normal
// RLS-protected client. Neither identifiers nor ownership come from form metadata.
async function verifiedBank(bankId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub || claims.role !== "authenticated" || claims.is_anonymous) return null;
  // This RLS-protected read checks the current Auth/account rows through
  // private.is_verified_user(): deleted, unverified and suspended owners are
  // denied even if they still hold a correctly signed, unexpired JWT.
  const bank = await supabase.from("banks").select("id").eq("id", bankId).eq("user_id", claims.sub).is("archived_at", null).maybeSingle();
  return bank.error || !bank.data ? null : { supabase, userId: claims.sub };
}
const unavailable = { ok: false as const, message: "This wallet is unavailable. Sign in again or return to My Wallets." };
const conflict = { ok: false as const, message: "This transaction changed or was deleted. Close this dialog, refresh the wallet and try again." };
function protectedFinancialError(error: { message?: string }, fallback: string) {
  if (error.message?.includes("Release reserved savings")) return "Withdraw or cancel reserved savings before reducing this wallet's balance.";
  if (error.message?.includes("Linked savings")) return "This expense was recorded using savings. Its purchase details must be preserved.";
  if (error.message?.includes("Linked payment")) return "This expense is linked to a paid reminder. Its amount, date and payment record must be preserved.";
  return fallback;
}

export async function saveTransaction(input: TransactionInput): Promise<MutationResult> {
  const parsed = validateTransaction(input, indianToday());
  if (!parsed.ok) return parsed;
  const value = parsed.value;
  try {
    const auth = await verifiedBank(value.bankId);
    if (!auth) return unavailable;
    const { supabase, userId } = auth;
    const fields = { activity: value.activity, amount: value.amount, transaction_date: value.date };
    let needsRecovery = false;
    if (value.updatedAt) {
      // Compare-and-swap prevents stale dialogs from overwriting another edit.
      // Preserve bank, folder/category links, type, notes and payment method.
      const result = await supabase.from("transactions").update(fields)
        .eq("transaction_id", value.transactionId).eq("bank_id", value.bankId).eq("user_id", userId)
        .eq("transaction_type", value.type).eq("updated_at", value.updatedAt).is("deleted_at", null)
        .select("transaction_id").maybeSingle();
      if (result.error) return { ok: false, message: protectedFinancialError(result.error, "Unable to update this transaction. Please try again.") };
      needsRecovery = !result.data;
    } else {
      // The browser generates one UUID per form and reuses it on retries.
      const result = await supabase.from("transactions").insert({
        ...fields, transaction_id: value.transactionId, bank_id: value.bankId,
        user_id: userId, transaction_type: value.type, payment_method: "Other",
      }).select("transaction_id").single();
      if (result.error && result.error.code !== "23505") return { ok: false, message: protectedFinancialError(result.error, "Unable to save this transaction. Please try again.") };
      needsRecovery = Boolean(result.error) || !result.data;
    }
    if (needsRecovery) {
      const previous = await supabase.from("transactions").select("activity, amount::text, transaction_type, transaction_date, deleted_at")
        .eq("transaction_id", value.transactionId).eq("bank_id", value.bankId).eq("user_id", userId).maybeSingle();
      const row = previous.data;
      if (previous.error || !row || row.deleted_at || row.activity !== value.activity || row.transaction_type !== value.type || row.transaction_date !== value.date || typeof row.amount !== "string" || toPaise(row.amount) !== toPaise(value.amount)) return conflict;
    }
    revalidatePath("/dashboard");
    return { ok: true };
  } catch { return { ok: false, message: "The connection was interrupted. Retry this submission or refresh the wallet to check whether it was saved." }; }
}

export async function deleteTransaction(input: { bankId: string; transactionId: string; updatedAt: string }): Promise<MutationResult> {
  if (!input || !validUuid(input.bankId) || !validUuid(input.transactionId) || !validVersion(input.updatedAt)) return conflict;
  try {
    const auth = await verifiedBank(input.bankId);
    if (!auth) return unavailable;
    const { supabase, userId } = auth;
    const result = await supabase.from("transactions").update({ deleted_at: new Date().toISOString() })
      .eq("transaction_id", input.transactionId).eq("bank_id", input.bankId).eq("user_id", userId)
      .eq("updated_at", input.updatedAt).is("deleted_at", null).select("transaction_id").maybeSingle();
    if (result.error) return { ok: false, message: protectedFinancialError(result.error, "Unable to delete this transaction. Please try again.") };
    if (!result.data) {
      // A lost successful response can safely be retried; never hard-delete.
      const previous = await supabase.from("transactions").select("deleted_at").eq("transaction_id", input.transactionId)
        .eq("bank_id", input.bankId).eq("user_id", userId).maybeSingle();
      if (previous.error || !previous.data?.deleted_at) return conflict;
    }
    revalidatePath("/dashboard");
    return { ok: true };
  } catch { return { ok: false, message: "Unable to reach your records. Retry or refresh the wallet to check whether the transaction was deleted." }; }
}
