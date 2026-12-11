import "server-only";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { validProfile } from "./validation";

export async function ensureProfile(supabase: Awaited<ReturnType<typeof createClient>>, user: User,
  details?: { full_name: string; username?: string }) {
  if (!user.email_confirmed_at || user.is_anonymous) return false;
  const existing = await supabase.from("profiles").select("user_id").eq("user_id", user.id).maybeSingle();
  if (existing.error) return false;
  if (existing.data) return true;
  const name = details?.full_name ?? user.user_metadata.full_name;
  // Keep legacy handles intact. New accounts sign in with email; the existing
  // schema still needs a unique internal handle, derived from the Auth ID.
  const username = details?.username ?? `u${user.id.replace(/-/g, "").slice(0, 29)}`;
  if (!validProfile(name, username)) return false;
  // Explicit allowlist; no roles or privileges copied from editable metadata.
  const result = await supabase.from("profiles").insert({ user_id: user.id, full_name: name.trim(), username });
  if (!result.error) return true;
  // A concurrent confirmation/login may already have created this profile.
  const retry = await supabase.from("profiles").select("user_id").eq("user_id", user.id).maybeSingle();
  return !retry.error && !!retry.data;
}
