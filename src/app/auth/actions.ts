"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { allowAuth } from "@/lib/auth/rate-limit";
import { validEmail, validPassword, validName } from "@/lib/auth/validation";
import { ensureProfile } from "@/lib/auth/profile";
import { readAccountAccess } from "@/lib/auth/roles";
import { normalizePhone } from "@/lib/auth/phone";

const failure = "Unable to sign in. Check your email or phone number and password, or try again later.";
export async function register(input: { fullName: string; email: string; phone: string; password: string; confirm: string }) {
  const fullName = typeof input?.fullName === "string" ? input.fullName.trim() : "";
  const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  const phone = normalizePhone(input?.phone);
  if (!validName(fullName) || !validEmail(email) || !phone || !validPassword(input?.password) || input.password !== input.confirm)
    return { ok: false, message: "Enter your name, email, phone number and matching passwords of 6–128 characters." };
  try {
    if (!await allowAuth("register", email)) return { ok: false, message: "Please wait a moment before trying to create your account again." };
    const lookup = await createAdminClient().rpc("resolve_phone_login", { p_phone: phone });
    const phoneReady = !lookup.error;
    // An unapplied additive migration must not take existing email signup down.
    // Never promise a working phone alias until the atomic signup trigger exists.
    if (lookup.error && !["PGRST202", "42883"].includes(lookup.error.code)) return { ok: false, message: "Your signup could not be completed. Please try again shortly." };
    if (lookup.data) return { ok: false, message: "Your signup could not be completed. Check your details or sign in if you already have an account." };
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({ email, password: input.password,
      options: { data: { full_name: fullName, phone } } });
    if (error) return { ok: false, message: "Your signup could not be completed. Please try again shortly, or sign in if you already have an account." };
    if (data.session && data.user?.email_confirmed_at && !data.user.is_anonymous) {
      try { await ensureProfile(supabase, data.user); } catch { /* Dashboard retries interrupted setup. */ }
    } else {
      if (data.session) await supabase.auth.signOut({ scope: "local" });
      return { ok: true, message: phoneReady ? "Account created. Check your email to confirm your account and continue to your dashboard." : "Account created. Check your email to confirm your account. Use your email and password; add your number under Account once phone sign-in setup is finished." };
    }
  } catch { return { ok: false, message: "We could not confirm your signup. Please try again shortly." }; }
  // Redirect outside the catch: Next.js uses a thrown response for navigation.
  redirect("/dashboard");
}
export async function login(input: { identifier: string; password: string }) {
  const rawIdentifier = typeof input?.identifier === "string" ? input.identifier.trim().toLowerCase() : "";
  const phone = rawIdentifier.includes("@") ? null : normalizePhone(rawIdentifier);
  const identifier = phone ?? rawIdentifier;
  if (!identifier || identifier.length > 254 || typeof input?.password !== "string" || !input.password || input.password.length > 128)
    return { message: failure };
  const started = Date.now();
  try {
    const allowed = await allowAuth("login", identifier);
    const checked = Date.now();
    if (!allowed) {
      if (checked - started > 500) console.info("Slow sign-in check", { limitMs: checked - started });
      return { message: failure };
    }
    let email = identifier;
    let resolved = true;
    if (phone) {
      const result = await createAdminClient().rpc("resolve_phone_login", { p_phone: phone });
      if (result.error) return { message: failure };
      resolved = typeof result.data === "string" && validEmail(result.data);
      email = resolved ? result.data as string : "invalid-user@invalid.invalid";
    } else if (!identifier.includes("@")) {
      if (!/^[a-z0-9_]{3,30}$/.test(identifier)) return { message: failure };
      const admin = createAdminClient();
      const { data, error } = await admin.from("profiles").select("user_id").eq("username", identifier).maybeSingle();
      if (error) return { message: failure };
      const result = data ? await admin.auth.admin.getUserById(data.user_id) : null;
      // Perform a password request even for missing usernames. Never return resolved email.
      resolved = !!result?.data.user?.email;
      email = result?.data.user?.email || "invalid-user@invalid.invalid";
    } else if (!validEmail(email)) return { message: failure };
    const supabase = await createClient();
    const ready = Date.now();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: input.password });
    const finished = Date.now();
    // Only elapsed times. Never log identifiers, credentials, errors or session data.
    if (finished - started > 500) console.info("Slow sign-in", {
      limitMs: checked - started, preparationMs: ready - checked, passwordMs: finished - ready,
    });
    if (!resolved || error || !data.user?.email_confirmed_at || data.user.is_anonymous) {
      if (data.session) await supabase.auth.signOut({ scope: "local" });
      return { message: failure };
    }
  } catch { return { message: failure }; }
  // The protected entry independently checks live permissions, routes admins,
  // and recovers missing profiles before rendering any private data. Repeating
  // those database reads here adds a round trip to every successful sign-in.
  redirect("/dashboard");
}
export async function logout() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) return { message: "Unable to sign out. Please try again." };
  redirect("/login");
}
export async function completeProfile(form: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email_confirmed_at || user.is_anonymous) redirect("/login");
  const access = await readAccountAccess(supabase);
  if (access.status !== "ACTIVE") redirect("/account-unavailable");
  if (access.role === "ADMIN") redirect("/admin/dashboard");
  const full_name = String(form.get("full_name") || "").trim();
  if (!validName(full_name)) redirect("/auth/complete-profile?error=invalid");
  if (!await allowAuth("profile", user.id)) redirect("/auth/complete-profile?error=retry");
  if (!await ensureProfile(supabase, user, { full_name })) redirect("/auth/complete-profile?error=unavailable");
  redirect("/dashboard");
}
