import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/auth/profile";

export async function GET(request: NextRequest) {
  const token_hash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  const finish = (path: string) => {
    const response = NextResponse.redirect(new URL(path, request.url));
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  };
  if (!token_hash || token_hash.length > 2048 || (type !== "email" && type !== "signup")) return finish("/login?status=invalid-link");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ token_hash, type });
  if (error || !data.user?.email_confirmed_at || data.user.is_anonymous) return finish("/login?status=invalid-link");
  if (!await ensureProfile(supabase, data.user)) return finish("/auth/complete-profile");
  const signedOut = await supabase.auth.signOut({ scope: "local" });
  if (signedOut.error) return finish("/login?status=retry");
  return finish("/login?status=verified");
}
