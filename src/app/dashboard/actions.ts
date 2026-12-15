"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { validateBankInput, type BankField, type CreateBankInput } from "@/lib/banks/validation";

type Result = { ok: true; bankId: string; warning?: string } | { ok: false; message: string; field?: BankField };

export async function createBank(input: CreateBankInput): Promise<Result> {
  const parsed = validateBankInput(input);
  if (!parsed.ok) return parsed;
  try {
    const supabase = await createClient();
    const { data, error: authError } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (authError || !claims?.sub || claims.role !== "authenticated" || claims.is_anonymous) {
      return { ok: false, message: "Please sign in with a verified account before creating a wallet." };
    }
    const user = { id: claims.sub };
    // The insert's RLS policy checks the live Auth/account rows, including
    // email verification and suspension. No separate Auth HTTP lookup is needed.
    const inserted = await supabase.from("banks").insert({
      id: parsed.requestId, user_id: user.id, name: parsed.name,
    }).select("id, name").single();
    let bank = inserted.data;
    if (inserted.error) {
      if (inserted.error.code !== "23505") return { ok: false, message: "Unable to create this wallet right now. Please try again." };
      // Recover a completed request after a lost response. Never overwrite a bank
      // or silently treat an unrelated name conflict as a successful request.
      const previous = await supabase.from("banks").select("id, name")
        .eq("id", parsed.requestId).eq("user_id", user.id).maybeSingle();
      if (previous.error || !previous.data || previous.data.name !== parsed.name) {
        return { ok: false, field: "name", message: "A wallet with this name already exists. Choose a different name." };
      }
      bank = previous.data;
    }
    if (!bank) return { ok: false, message: "Unable to confirm wallet creation. Please retry this submission." };

    let warning: string | undefined;
    if (parsed.age !== null) {
      // Optional profile age is a separate RLS-protected write. Without a new DB
      // function it is not atomic with bank insertion; report partial failure
      // honestly rather than implying the saved bank was rolled back.
      try {
        const savedAge = await supabase.from("profiles").update({ age_at_reference: parsed.age })
          .eq("user_id", user.id).select("user_id").maybeSingle();
        if (savedAge.error || !savedAge.data) warning = "Your wallet was created, but your age could not be saved. You can continue using the wallet.";
      } catch {
        warning = "Your wallet was created, but your age could not be saved. You can continue using the wallet.";
      }
    }
    revalidatePath("/dashboard");
    return { ok: true, bankId: bank.id, warning };
  } catch {
    return { ok: false, message: "Unable to reach your wallet records. Please try again." };
  }
}
