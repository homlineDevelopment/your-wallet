"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { allowAuth } from "@/lib/auth/rate-limit";
import { validEmail, validPassword, validName } from "@/lib/auth/validation";
import { ensureProfile } from "@/lib/auth/profile";
import { readAccountAccess } from "@/lib/auth/roles";

const failure = "Unable to sign in. Check your email and password, or try again later.";
export async function register(input: { fullName: string; email: string; password: string; confirm: string }) {
  const fullName = typeof input?.fullName === "string" ? input.fullName.trim() : "";
  const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!validName(fullName) || !validEmail(email) || !validPassword(input?.password) || input.password !== input.confirm)
    return { ok: false, message: "Enter your name, a valid email and matching passwords of 6–128 characters." };
  try {
    if (!await allowAuth("register", email)) return { ok: false, message: "Please wait a moment before trying to create your account again." };
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({ email, password: input.password,
      options: { data: { full_name: fullName } } });
    // Auto-confirmed signups can create the owner-scoped profile immediately.
    // A transient profile failure must not report that Auth account creation failed;
    // sign-in retries profile setup using the same saved registration details.
    if (!error && data.session && data.user) {
      try { await ensureProfile(supabase, data.user); } catch { /* Retried on sign-in. */ }
    }
    // Registration returns to sign-in; do not leave a newly created session here.
    if (data.session) await supabase.auth.signOut({ scope: "local" });
    if (error) return { ok: false, message: "Your signup could not be completed. Please try again shortly, or sign in if you already have an account." };
    return { ok: true, message: "Account created. You can now sign in with your email and password." };
  } catch { return { ok: false, message: "We could not confirm your signup. Please try again shortly." }; }
}
export async function login(input: { identifier: string; password: string }) {
  const identifier = typeof input?.identifier === "string" ? input.identifier.trim().toLowerCase() : "";
  if (!identifier || identifier.length > 254 || typeof input?.password !== "string" || !input.password || input.password.length > 128)
    return { message: failure };
  let destination = "/dashboard";
  try {
    if (!await allowAuth("login", identifier)) return { message: failure };
    let email = identifier;
    let resolved = true;
    if (!identifier.includes("@")) {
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
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: input.password });
    if (!resolved || error || !data.user?.email_confirmed_at || data.user.is_anonymous) {
      if (data.session) await supabase.auth.signOut({ scope: "local" });
      return { message: failure };
    }
    // These owner-scoped reads are independent. Do not serialize a profile
    // round trip behind the permissions lookup on every successful login.
    const [access, profile] = await Promise.all([
      readAccountAccess(supabase),
      supabase.from("profiles").select("user_id").eq("user_id", data.user.id).maybeSingle(),
    ]);
    if (access.status !== "ACTIVE") destination = "/account-unavailable";
    else if (access.role === "ADMIN") destination = "/admin/dashboard";
    else if (profile.error) return { message: failure };
    else if (!profile.data && !await ensureProfile(supabase, data.user)) destination = "/auth/complete-profile";
  } catch { return { message: failure }; }
  redirect(destination);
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
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login?status=verified");
}
