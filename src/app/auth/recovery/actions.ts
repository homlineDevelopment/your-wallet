"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { allowAuth } from "@/lib/auth/rate-limit";
import { validPassword } from "@/lib/auth/validation";

export async function resetRecoveredPassword(input: { tokenHash: string; password: string; confirm: string }) {
  if (!input || typeof input.tokenHash !== "string" || !/^[a-f0-9]{32,256}$/i.test(input.tokenHash)
    || !validPassword(input.password) || input.password !== input.confirm)
    return { message: "Use a valid reset link and matching passwords with 8–128 characters, uppercase, lowercase, a number and a symbol." };
  if (!await allowAuth("password-recovery", input.tokenHash)) return { message: "Too many attempts. Try again later." };
  const supabase = await createClient();
  try {
    // Consume the emailed recovery token only on explicit submission. Never
    // authorize a reset from a user ID, email field or an unrelated session.
    const verified = await supabase.auth.verifyOtp({ token_hash: input.tokenHash, type: "recovery" });
    if (verified.error || !verified.data.user?.email_confirmed_at || verified.data.user.is_anonymous)
      return { message: "This password reset link is invalid or expired. Ask for a new reset email." };
    const result = await supabase.auth.updateUser({ password: input.password });
    if (result.error) {
      await supabase.auth.signOut({ scope: "local" });
      return { message: "The password could not be changed. Ask for a new reset email and try a different strong password." };
    }
    const signedOut = await supabase.auth.signOut({ scope: "global" });
    if (signedOut.error) return { message: "Password changed, but sessions could not be signed out. Sign out before signing in again." };
  } catch { return { message: "Unable to confirm the password change. Try signing in, or ask for a new reset email." }; }
  redirect("/login?status=password-reset");
}
