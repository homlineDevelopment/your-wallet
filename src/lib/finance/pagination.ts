import type { BankSnapshot } from "./types";

export function selectSnapshotPage(snapshot: BankSnapshot | null, requested: string | null): BankSnapshot | null {
  if (!snapshot?.cachedTransactions) return snapshot;
  const parsed = requested && /^\d{1,8}$/.test(requested) ? Number(requested) : 1;
  const page = Math.min(Math.max(1, parsed), snapshot.pages);
  return { ...snapshot, page, transactions: snapshot.cachedTransactions.slice((page - 1) * snapshot.pageSize, page * snapshot.pageSize) };
}
