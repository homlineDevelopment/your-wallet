import { createClient } from "@/lib/supabase/server";
import { readAccountAccess } from "@/lib/auth/roles";
import { loadOverview } from "@/lib/planning/data";

const headers = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };
export async function GET() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (error || !claims?.sub || claims.role !== "authenticated" || claims.is_anonymous)
      return Response.json({ status: "error", message: "Please sign in again." }, { status: 401, headers });
    const access = await readAccountAccess(supabase);
    if (access.status !== "ACTIVE" || access.role !== "USER")
      return Response.json({ status: "error", message: "This account cannot access private planning records." }, { status: 403, headers });
    const result = await loadOverview(supabase);
    return Response.json(result, { headers });
  } catch {
    return Response.json({ status: "error", message: "Your overview could not be loaded. Please retry." }, { status: 503, headers });
  }
}
