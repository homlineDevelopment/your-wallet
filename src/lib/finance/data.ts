import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { reportFromChronologicalRows, transactionOrder } from "./report";
import { toPaise } from "./money";
import type { AgeReference, BankSnapshot, TransactionRecord } from "./types";

export const TRANSACTION_COLUMNS = "transaction_id, activity, amount::text, transaction_type, transaction_date, created_at, updated_at";
export const PAGE_SIZE = 10;

/** Exhaust the API using a stable UUID cursor, including projects with smaller row caps.
 * Never return partial totals when any batch fails. No privileged client or cached user data.
 */
export async function loadBankSnapshot(supabase: SupabaseClient, userId: string, bankId: string, requestedPage: number, today: string, reference: AgeReference): Promise<BankSnapshot> {
  return snapshotFromRows(await loadWalletRows(supabase, userId, bankId), requestedPage, today, reference);
}

export async function loadWalletRows(supabase: SupabaseClient, userId: string, bankId: string): Promise<TransactionRecord[]> {
  const rows: TransactionRecord[] = [];
  let cursor: string | null = null;
  for (;;) {
    let query = supabase.from("transactions").select(TRANSACTION_COLUMNS, cursor ? undefined : { count: "exact" })
      .eq("user_id", userId).eq("bank_id", bankId).is("deleted_at", null)
      .order("transaction_id", { ascending: true }).limit(1000);
    if (cursor) query = query.gt("transaction_id", cursor);
    const { data, error, count } = await query.returns<TransactionRecord[]>();
    if (error || !data) throw new Error("Unable to load all financial records.");
    if (!data.length) break;
    for (const row of data) {
      // Fail closed if an API/schema change stops preserving exact decimal strings.
      if (typeof row.amount !== "string" || toPaise(row.amount) <= BigInt(0)) throw new Error("Invalid financial record.");
      rows.push(row);
    }
    // The first response can prove the complete history fits in one batch.
    // Avoid an empty follow-up request without assuming the project's row cap.
    // Larger histories (or missing count metadata) still exhaust the cursor.
    if (!cursor && count === data.length) break;
    const next: string = data[data.length - 1].transaction_id;
    if (cursor && next <= cursor) throw new Error("Unable to advance financial history.");
    cursor = next;
  }
  return rows;
}

export function snapshotFromRows(rows: TransactionRecord[], requestedPage: number, today: string, reference: AgeReference): BankSnapshot {
  const sorted = rows.toSorted(transactionOrder);
  const report = reportFromChronologicalRows(sorted, today, reference);
  sorted.reverse();
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.trunc(requestedPage) || 1), pages);
  return { report, transactions: sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), count: rows.length, page, pages, pageSize: PAGE_SIZE,
    // Small wallets already fit in one validated read. Reuse that snapshot for
    // browser pagination; cap it to avoid increasing large-wallet payload sizes.
    ...(rows.length <= 100 ? { cachedTransactions: sorted } : {}) };
}
