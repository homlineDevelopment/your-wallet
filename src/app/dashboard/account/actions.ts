"use server";
import { revalidatePath } from "next/cache";
import { requireActiveAccount } from "@/lib/auth/roles";
import { normalizePhone } from "@/lib/auth/phone";

export async function savePhoneLogin(input: { phone: string }) {
  const phone = normalizePhone(input?.phone);
  if (!phone) return { ok: false, message: "Enter a 10-digit Indian mobile number or include +country code." };
  const { supabase } = await requireActiveAccount();
  try {
    const r = await supabase.rpc("set_my_phone_login", { p_phone: phone });
    if (r.error) return { ok: false, message: r.error.code === "23505" ? "That phone number is already used by another account." : "Your phone number could not be saved. Please retry after account setup is complete." };
  } catch { return { ok: false, message: "Connection interrupted. Refresh to check your phone number, or retry." }; }
  revalidatePath("/dashboard/account");
  return { ok: true, message: "Phone number saved. You can sign in with your email or this number and the same password." };
}
