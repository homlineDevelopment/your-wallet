import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function fixture({ production = false, redis = false, kv = false, redisResult = 1, redisFailure = false, env = {} } = {}) {
  const calls = [];
  let now = 1000000;
  const exports = {};
  const dependencies = { "server-only": {}, "node:crypto": { createHash }, "next/headers": { headers: async () => ({ get: () => null }) } };
  const js = ts.transpileModule(fs.readFileSync("src/lib/auth/rate-limit.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(js, { exports, Date: class extends Date { static now() { return now; } },
    process: { env: { NODE_ENV: production ? "production" : "development", ...(redis ? { UPSTASH_REDIS_REST_URL: "https://redis.invalid", UPSTASH_REDIS_REST_TOKEN: "test-only" } : {}),
      ...(kv ? { KV_REST_API_URL: "https://vercel-redis.invalid", KV_REST_API_TOKEN: "test-only" } : {}), ...env } },
    AbortSignal, fetch: async (_url, options) => { calls.push(JSON.parse(options.body)); if (redisFailure) throw Error("Redis unavailable"); return { ok: true, json: async () => Array.isArray(redisResult) ? redisResult : [{ result: redisResult }, { result: redisResult }] }; },
    require: name => dependencies[name] });
  return { ...exports, calls, advance: milliseconds => { now += milliseconds; } };
}

test("admin budgets do not consume login retries and retain separate time windows", async () => {
  const f = fixture();
  for (let i = 0; i < 20; i++) assert.equal(await f.allowAuth("admin-write", "operator"), true);
  assert.equal(await f.allowAuth("admin-write", "operator"), false);
  for (let i = 0; i < 8; i++) assert.equal(await f.allowAuth("login", "operator"), true);
  assert.equal(await f.allowAuth("login", "operator"), false);
  f.advance(61000);
  assert.equal(await f.allowAuth("admin-write", "operator"), true);
  assert.equal(await f.allowAuth("login", "operator"), false);
});

test("shared Redis expiration matches admin and authentication windows", async () => {
  const f = fixture({ redis: true, production: true });
  await f.allowAuth("admin-read", "operator");
  assert.equal(f.calls.length, 1);
  assert.ok(f.calls[0].every(call => call.at(-1) === "60"));
  f.calls.length = 0;
  await f.allowAuth("login", "operator");
  assert.equal(f.calls.length, 1);
  assert.ok(f.calls[0].every(call => call.at(-1) === "900"));
});

test("production authentication and administration fail closed without Redis", async () => {
  const f = fixture({ production: true });
  assert.equal(await f.allowAuth("login", "operator"), false);
  assert.equal(await f.allowAuth("admin-write", "operator"), false);
});

test("Vercel KV credentials enable production signup while retaining remote limits and fail-closed behavior", async () => {
  const allowed = fixture({ production: true, kv: true });
  assert.equal(await allowed.allowAuth("register", "member@example.invalid"), true);
  assert.equal(allowed.calls.length, 1);
  assert.ok(allowed.calls[0].every(call => call.at(-1) === "900"));
  assert.equal(await fixture({ production: true, kv: true, redisResult: 4 }).allowAuth("register", "member@example.invalid"), false);
  assert.equal(await fixture({ production: true, kv: true, redisFailure: true }).allowAuth("register", "member@example.invalid"), false);
});

test("an incomplete explicit Upstash pair is never combined with a Vercel KV token", async () => {
  const f = fixture({ production: true, kv: true, env: { UPSTASH_REDIS_REST_URL: "https://other-redis.invalid" } });
  assert.equal(await f.allowAuth("register", "member@example.invalid"), false);
  assert.equal(f.calls.length, 0);
});

test("pipeline rejects either exhausted counter and malformed or failed commands", async () => {
  for (const redisResult of [
    [{ result: 41 }, { result: 1 }],
    [{ result: 1 }, { result: 9 }],
    [{ result: 1 }, { error: "Unavailable" }],
    [{ result: 1 }], [],
    [{ result: 1 }, { result: "1" }],
    [{ result: 1 }, { result: 0 }],
    [{ result: 1 }, { result: 1.5 }],
  ]) {
    assert.equal(await fixture({ production: true, redis: true, redisResult }).allowAuth("login", "member"), false);
  }
});
