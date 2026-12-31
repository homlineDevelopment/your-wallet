// Best-effort connection reuse on a warm function instance. This route has
// no account input and never participates in the decision to allow a login.
let nextPreparation = 0;

async function prepare(base: string | undefined, path: string, headers: Record<string, string>) {
  if (!base?.startsWith("https://")) return;
  const response = await fetch(new URL(path, base), {
    headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(1500),
  });
  // Drain the small health response so the HTTP connection can be reused.
  await response.arrayBuffer();
}

export async function HEAD(request: Request) {
  const now = Date.now();
  if (request.headers.get("sec-fetch-site") === "same-origin" && now >= nextPreparation) {
    nextPreparation = now + 60_000;
    const env = process.env;
    const standalone = env.UPSTASH_REDIS_REST_URL || env.UPSTASH_REDIS_REST_TOKEN;
    const url = standalone ? env.UPSTASH_REDIS_REST_URL : env.KV_REST_API_URL;
    const token = standalone ? env.UPSTASH_REDIS_REST_TOKEN : env.KV_REST_API_TOKEN;
    const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    await Promise.allSettled([
      token && prepare(url, "/ping", { Authorization: `Bearer ${token}` }),
      key && prepare(env.NEXT_PUBLIC_SUPABASE_URL, "/auth/v1/health", { apikey: key }),
    ]);
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
}
