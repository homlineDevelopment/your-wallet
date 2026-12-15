import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";

const local = new Map<string, { count: number; until: number }>();
const script = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n";

export async function allowAuth(action: string, identifier: string): Promise<boolean> {
  const h = await headers();
  // Set only to a header overwritten by your trusted reverse proxy.
  const header = process.env.AUTH_TRUSTED_IP_HEADER;
  const ip = header ? h.get(header)?.split(',')[0]?.trim() || "unknown" : "shared";
  const hash = (s: string) => createHash("sha256").update(s).digest("hex");
  const keys = [`auth:${action}:ip:${hash(ip)}`, `auth:${action}:id:${hash(identifier.toLowerCase())}`];
  const limits = action === "register" ? [10, 3] : action === "admin-read" ? [600, 240] : action === "admin-write" ? [60, 20] : [40, 8];
  const windowSeconds = action === "admin-read" || action === "admin-write" ? 60 : 900;
  // The Vercel Upstash integration injects KV_* names. Keep support for
  // standalone Upstash settings, and never mix credentials from two pairs.
  const standalone = Boolean(process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_REDIS_REST_TOKEN);
  const url = standalone ? process.env.UPSTASH_REDIS_REST_URL : process.env.KV_REST_API_URL;
  const token = standalone ? process.env.UPSTASH_REDIS_REST_TOKEN : process.env.KV_REST_API_TOKEN;
  if (url && token) {
    try {
      // Pipeline both atomic counters in one HTTP request. Keep each counter's
      // increment + expiry in Lua and reject the attempt if either command fails.
      const response = await fetch(`${url.replace(/\/$/, "")}/pipeline`, { method: "POST", cache: "no-store",
        signal: AbortSignal.timeout(5000),
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(keys.map(key => ["EVAL", script, "1", key, String(windowSeconds)])),
      });
      if (!response.ok) throw new Error("Rate limit unavailable");
      const data: unknown = await response.json();
      if (!Array.isArray(data) || data.length !== keys.length) return false;
      return data.every((item, i) => item && !item.error
        && typeof item.result === "number" && Number.isSafeInteger(item.result)
        && item.result > 0 && item.result <= limits[i]);
    } catch { return false; }
  }
  // Distributed production deployments must fail closed without shared storage.
  if (process.env.NODE_ENV === "production") return false;
  const now = Date.now();
  for (const [key, item] of local) if (item.until <= now) local.delete(key);
  if (local.size > 10000) return false;
  return keys.map((key, i) => {
    const item = local.get(key) || { count: 0, until: now + windowSeconds * 1000 };
    item.count++; local.set(key, item); return item.count <= limits[i];
  }).every(Boolean);
}
