"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { allowAuth } from "@/lib/auth/rate-limit";
import { validUuid } from "@/lib/finance/validation";
import type { AdminActionResult } from "@/lib/admin/types";

export async function manageUserAccount(input: { userId: string; action: "delete" | "reset-password"; confirmed: boolean }): Promise<AdminActionResult> {
  const { supabase, user } = await requireAdmin();
  if (!input || !validUuid(input.userId) || input.userId === user.id || input.confirmed !== true
    || !["delete", "reset-password"].includes(input.action)) return { ok: false, message: "Choose another user and confirm the action." };
  if (!await allowAuth("admin-account", user.id) || !await allowAuth(`admin-account-${input.action}`, input.userId))
    return { ok: false, message: "Too many account requests. Try again later." };
  try {
    const target = await supabase.rpc("admin_account_target", { p_user_id: input.userId });
    if (target.error || typeof target.data !== "string" || !target.data)
      return { ok: false, message: "Account unavailable. Only user accounts can be managed here." };
    const admin = createAdminClient();
    if (input.action === "delete") {
      // Auth deletion and the database cleanup trigger succeed or roll back together.
      const result = await admin.auth.admin.deleteUser(input.userId, false);
      if (result.error) return { ok: false, message: "Account could not be deleted. Refresh and try again." };
      revalidatePath("/admin/dashboard");
      return { ok: true, message: "User account and all its wallet records deleted." };
    }
    const origin = new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000");
    if (process.env.NODE_ENV === "production" && origin.protocol !== "https:") throw Error("HTTPS required");
    // Stateless client: recovery works in the recipient's browser without a PKCE
    // verifier stored in the administrator's session cookies.
    const result = await admin.auth.resetPasswordForEmail(target.data, { redirectTo: `${origin.origin}/auth/recovery` });
    if (result.error) return { ok: false, message: "Password reset email could not be sent. Try again later." };
    return { ok: true, message: "Password reset email requested. The user can follow the email link to choose a new password." };
  } catch { return { ok: false, message: "Connection interrupted. Refresh and check the account before retrying." }; }
}
