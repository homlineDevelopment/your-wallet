import { fromPaise, toPaise } from "./money";
import type { Balance } from "../planning/types";

export function walletTotals(wallets: { id: string }[], balances: Balance[]) {
  const byId = new Map(balances.map(b => [b.bank_id, b]));
  if (byId.size !== wallets.length || balances.length !== wallets.length) return null;
  let total = BigInt(0), reserved = BigInt(0);
  for (const wallet of wallets) {
    const row = byId.get(wallet.id);
    if (!row) return null;
    total += toPaise(row.total);
    reserved += toPaise(row.reserved);
  }
  return { byId, total: fromPaise(total), reserved: fromPaise(reserved), available: fromPaise(total - reserved) };
}
