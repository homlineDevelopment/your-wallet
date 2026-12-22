"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/roles";
import { validUuid } from "@/lib/finance/validation";
import { allowAuth } from "@/lib/auth/rate-limit";
import { normalizeWalletName } from "@/lib/banks/validation";

export async function renameWallet(input: { walletId: string; name: string }) {
  const name = normalizeWalletName(input?.name);
  if (!input || !validUuid(input.walletId) || !name)
    return { ok: false, message: "Enter a wallet name between 1 and 80 characters." };
  // The owner-scoped UPDATE's RLS verifies live account state in the same write.
  const { supabase, user } = await requireSession();
  try {
    const result = await supabase.from("banks").update({ name })
      .eq("id", input.walletId).eq("user_id", user.id).is("archived_at", null)
      .select("id, name").maybeSingle();
    if (result.error) return { ok: false, message: result.error.code === "23505"
      ? "A wallet with this name already exists. Choose a different name."
      : "Wallet could not be renamed. Please try again." };
    if (!result.data) return { ok: false, message: "Wallet unavailable. Refresh your wallets and try again." };
  } catch { return { ok: false, message: "Connection interrupted. Please retry saving the wallet name." }; }
  for (const path of ["/dashboard", "/dashboard/goals", "/dashboard/payments", "/dashboard/notifications"]) revalidatePath(path);
  return { ok: true, message: "Wallet renamed." };
}

export async function deleteWallet(input: { walletId: string; confirmation: string }) {
  // delete_own_wallet verifies live account state and ownership atomically.
  const { supabase, user } = await requireSession();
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
