"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { allowAuth } from "@/lib/auth/rate-limit";
import { validPassword } from "@/lib/auth/validation";

export async function resetRecoveredPassword(input: { tokenHash: string; password: string; confirm: string }) {
  if (!input || typeof input.tokenHash !== "string" || !/^[a-f0-9]{32,256}$/i.test(input.tokenHash)
    || !validPassword(input.password) || input.password !== input.confirm)
    return { message: "Use a valid reset link and matching passwords of 6–128 characters." };
  if (!await allowAuth("password-recovery", input.tokenHash)) return { message: "Too many attempts. Try again later." };
  const supabase = await createClient();
  try {
    // Consume the emailed recovery token only on explicit submission. Never
    // authorize a reset from a user ID, email field or an unrelated session.
    const verified = await supabase.auth.verifyOtp({ token_hash: input.tokenHash, type: "recovery" });
    if (verified.error || !verified.data.user?.email_confirmed_at || verified.data.user.is_anonymous)
      return { message: "This password reset link is invalid or expired. Request a new reset email." };
    const result = await supabase.auth.updateUser({ password: input.password });
    if (result.error) {
      // Never log the error object: requests can contain recovery credentials.
      console.error("Password recovery update rejected", {
        code: result.error.code,
        status: result.error.status,
      });
      await supabase.auth.signOut({ scope: "local" });
      // Verification consumes the token even when the password is rejected.
      // Do not suggest retrying the same single-use link.
      const nextStep = " Request a new reset email before trying again.";
      if (result.error.code === "same_password")
        return { message: "Choose a password different from your current password." + nextStep };
      if (result.error.code === "weak_password")
        return { message: "This password does not meet the account's password security requirements. Choose a longer, unique password with uppercase and lowercase letters, numbers and symbols." + nextStep };
      if (result.error.code === "over_request_rate_limit")
        return { message: "Too many password change attempts. Wait a few minutes." + nextStep };
      if (result.error.code === "reauthentication_needed" || result.error.code === "reauthentication_not_valid")
        return { message: "Supabase requires additional verification to change this password. Contact support if a fresh reset link still fails." + nextStep };
      return { message: "The password service could not complete the change. If this continues with a fresh link, contact support." + nextStep };
    }
    const signedOut = await supabase.auth.signOut({ scope: "global" });
    if (signedOut.error) return { message: "Password changed, but sessions could not be signed out. Sign out before signing in again." };
  } catch { return { message: "Unable to confirm the password change. Try signing in, or ask for a new reset email." }; }
  redirect("/login?status=password-reset");
}
