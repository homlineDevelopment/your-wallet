"use server";

import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { validEmail } from "@/lib/auth/validation";
import { allowAuth } from "@/lib/auth/rate-limit";

export async function requestPasswordReset(input: { email: string }) {
  const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!validEmail(email)) return { ok: false, message: "Enter a valid email address." };
  if (!await allowAuth("password-reset-request", email)) return { ok: false, message: "Too many requests. Please try again later." };
  try {
    const origin = new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000");
    if (process.env.NODE_ENV === "production" && origin.protocol !== "https:") throw Error("HTTPS required");
    const { url, publishableKey } = getSupabaseConfig();
    // Stateless public client: no admin key, account lookup, session cookie or
    // PKCE verifier tied to this browser. The emailed token proves ownership.
    const supabase = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin.origin}/auth/recovery` });
    if (error && !["user_not_found", "email_not_confirmed"].includes(error.code ?? ""))
      return { ok: false, message: "Unable to request a reset email right now. Please try again shortly." };
    return { ok: true, message: "If an account exists for this email, you’ll receive a password reset link. Check your inbox and spam folder." };
  } catch { return { ok: false, message: "Unable to request a reset email right now. Please try again shortly." }; }
}
