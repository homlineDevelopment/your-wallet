"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { allowAuth } from "@/lib/auth/rate-limit";
import { validEmail, validPassword, validProfile } from "@/lib/auth/validation";
import { ensureProfile } from "@/lib/auth/profile";
import { readAccountAccess } from "@/lib/auth/roles";

const failure = "Unable to sign in. Check your credentials and email verification, or try again later.";
export async function register(input: { fullName: string; username: string; email: string; password: string; confirm: string }) {
  const fullName = typeof input?.fullName === "string" ? input.fullName.trim() : "";
  const username = typeof input?.username === "string" ? input.username.trim().toLowerCase() : "";
  const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!validProfile(fullName, username) || !validEmail(email) || !validPassword(input?.password) || input.password !== input.confirm)
    return { message: "Check your name, username, email and password requirements." };
  try {
    if (!await allowAuth("register", email)) return { message: "Unable to register right now. Please try again later." };
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({ email, password: input.password,
      options: { data: { full_name: fullName, username }, emailRedirectTo: `${siteUrl()}/auth/confirm` } });
    // Confirmation must be enabled; never leave an auto-confirmed session here.
    if (data.session) await supabase.auth.signOut({ scope: "local" });
    if (error) return { message: "Unable to register. Check your details or try signing in, then try again later." };
    return { message: "If registration is available for this email, a verification link will arrive shortly. Check your inbox and spam folder." };
  } catch { return { message: "Unable to register right now. Please try again later." }; }
}
function siteUrl() {
  const url = new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000");
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") throw new Error("HTTPS site URL required");
  return url.origin;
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
    const access = await readAccountAccess(supabase);
    if (access.status !== "ACTIVE") destination = "/account-unavailable";
    else if (access.role === "ADMIN") destination = "/admin/dashboard";
    else if (!await ensureProfile(supabase, data.user)) destination = "/auth/complete-profile";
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
  const username = String(form.get("username") || "").trim().toLowerCase();
  if (!validProfile(full_name, username)) redirect("/auth/complete-profile?error=invalid");
  if (!await allowAuth("profile", user.id)) redirect("/auth/complete-profile?error=retry");
  if (!await ensureProfile(supabase, user, { full_name, username })) redirect("/auth/complete-profile?error=unavailable");
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login?status=verified");
}
