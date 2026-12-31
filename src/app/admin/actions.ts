"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, readAccountAccess } from "@/lib/auth/roles";
import { allowAuth } from "@/lib/auth/rate-limit";
import { validPassword, validProfile } from "@/lib/auth/validation";
import { validUuid } from "@/lib/finance/validation";
import { ensureProfile } from "@/lib/auth/profile";
import type { AdminActionResult } from "@/lib/admin/types";

export async function changeAccountStatus(input: { userId: string; status: string; reason: string }): Promise<AdminActionResult> {
  const { supabase, user } = await requireAdmin();
  if (!input || !validUuid(input.userId) || !["ACTIVE", "SUSPENDED"].includes(input.status)
    || typeof input.reason !== "string" || !input.reason.trim() || input.reason.trim().length > 500) return { ok: false, message: "Choose an account, a valid status and a reason (1–500 characters)." };
  if (input.userId === user.id) return { ok: false, message: "You cannot change your own account status." };
  if (!await allowAuth("admin-write", user.id)) return { ok: false, message: "Too many administrative changes. Try again shortly." };
  try {
    const result = await supabase.rpc("admin_set_user_status", { p_user_id: input.userId, p_status: input.status, p_reason: input.reason.trim() });
    if (result.error) return { ok: false, message: "This change could not be saved. Only USER accounts can be managed here. Refresh and check your access." };
  } catch { return { ok: false, message: "Connection interrupted. Refresh to check the account status before retrying." }; }
  revalidatePath("/admin/dashboard");
  return { ok: true, message: input.status === "SUSPENDED" ? "Account suspended. Existing sessions can no longer access protected records." : "Account activated." };
}

export async function saveAdminProfile(input: { fullName: string; username: string }): Promise<AdminActionResult> {
  const { supabase, user } = await requireAdmin();
  if (!input || !validProfile(input.fullName, input.username)) return { ok: false, message: "Enter a name (2–120 characters) and a lowercase username (3–30 letters, numbers or underscores)." };
  if (!await allowAuth("admin-write", user.id)) return { ok: false, message: "Too many changes. Try again shortly." };
  try {
    const details = { full_name: input.fullName.trim(), username: input.username };
    const update = () => supabase.from("profiles").update(details)
      .eq("user_id", user.id).select("user_id").maybeSingle();
    // The guarded update also tells us whether profile recovery is needed.
    let result = await update();
    if (!result.error && !result.data) {
      const identity = await supabase.auth.getUser();
      if (identity.error || !identity.data.user || identity.data.user.id !== user.id)
        return { ok: false, message: "Please sign in again before updating your profile." };
      if (!await ensureProfile(supabase, identity.data.user, details))
        return { ok: false, message: "Your profile could not be created. Try another username or retry later." };
      result = await update();
    }
    if (result.error || !result.data) return { ok: false, message: "Profile could not be saved. The username may already be taken, or your profile needs completing." };
  } catch { return { ok: false, message: "Unable to reach your profile. Please try again." }; }
  revalidatePath("/admin/dashboard");
  return { ok: true, message: "Profile updated." };
}

export async function changeAdminPassword(input: { current: string; password: string; confirm: string }): Promise<AdminActionResult> {
  const { supabase, user } = await requireAdmin();
  if (!input || typeof input.current !== "string" || !input.current || input.current.length > 128
    || !validPassword(input.password) || input.password !== input.confirm) return { ok: false, message: "Enter your current password and matching new passwords (6–128 characters)." };
  if (!await allowAuth("admin-password", user.id)) return { ok: false, message: "Too many password attempts. Try again later." };
  try {
    if (!user.email) return { ok: false, message: "An email identity is required for this change." };
    const checked = await supabase.auth.signInWithPassword({ email: user.email, password: input.current });
    if (checked.error || checked.data.user?.id !== user.id) return { ok: false, message: "Current password could not be verified." };
    const access = await readAccountAccess(supabase);
    if (access.role !== "ADMIN" || access.status !== "ACTIVE") return { ok: false, message: "Your account no longer has active administrative access." };
    const result = await supabase.auth.updateUser({ password: input.password });
    if (result.error) return { ok: false, message: "Password could not be changed. Supabase may require reauthentication or a different password. Try again or contact your project operator." };
    return { ok: true, message: "Password changed. Your current session remains signed in." };
  } catch { return { ok: false, message: "Unable to change your password right now. Please try again." }; }
}
