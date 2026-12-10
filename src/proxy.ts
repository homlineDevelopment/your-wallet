import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Public pages and branding must not depend on Auth configuration or uptime.
  // Every protected page and Server Action independently verifies its caller.
  matcher: ["/dashboard/:path*", "/admin/:path*", "/auth/:path*"],
};
