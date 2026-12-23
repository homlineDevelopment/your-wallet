import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "./config";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = getSupabaseConfig();

  // Create a separate server client for every request.
  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([name, value]) =>
          response.headers.set(name, value),
        );
      },
    },
  });

  // Only refresh expiring sessions here. getClaims() also verifies identity,
  // which protected pages already do in requireSession(). With legacy signing
  // keys that verification calls Auth over the network, delaying every page
  // behind a duplicate request. Never use this unverified session to authorize
  // access: pages/actions verify identity and live account permissions themselves.
  await supabase.auth.getSession();

  // Preserve refreshed cookies and the SDK's cache-control headers.
  return response;
}
