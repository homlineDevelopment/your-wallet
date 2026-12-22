"use server";

import { revalidatePath } from "next/cache";
import { requireActiveAccount } from "@/lib/auth/roles";
import { validUuid } from "@/lib/finance/validation";
import { allowAuth } from "@/lib/auth/rate-limit";

export async function deleteWallet(input: { walletId: string; confirmation: string }) {
  const { supabase, user } = await requireActiveAccount();
  if (!input || !validUuid(input.walletId) || input.confirmation !== "delete")
    return { ok: false, message: "Type delete to confirm wallet deletion." };
  if (!await allowAuth("wallet-delete", user.id)) return { ok: false, message: "Too many requests. Try again shortly." };
  try {
    const result = await supabase.rpc("delete_own_wallet", { p_wallet_id: input.walletId });
    if (result.error) return { ok: false, message: result.error.code === "23514" || result.error.code === "23503" ? "Wallet deletion needs a site update. Please ask the site owner to finish setup, then try again." : "Wallet could not be deleted. Refresh and try again." };
  } catch { return { ok: false, message: "Connection interrupted. Refresh to check whether the wallet was deleted." }; }
  for (const path of ["/dashboard", "/dashboard/goals", "/dashboard/payments", "/dashboard/notifications"]) revalidatePath(path);
  return { ok: true, message: "Wallet and its records deleted." };
}
