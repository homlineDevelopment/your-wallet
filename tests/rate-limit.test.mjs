import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function fixture({ production = false, redis = false } = {}) {
  const calls = [];
  let now = 1000000;
  const exports = {};
  const dependencies = { "server-only": {}, "node:crypto": { createHash }, "next/headers": { headers: async () => ({ get: () => null }) } };
  const js = ts.transpileModule(fs.readFileSync("src/lib/auth/rate-limit.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(js, { exports, Date: class extends Date { static now() { return now; } },
    process: { env: { NODE_ENV: production ? "production" : "development", ...(redis ? { UPSTASH_REDIS_REST_URL: "https://redis.invalid", UPSTASH_REDIS_REST_TOKEN: "test-only" } : {}) } },
    AbortSignal, fetch: async (_url, options) => { calls.push(JSON.parse(options.body)); return { ok: true, json: async () => ({ result: 1 }) }; },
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
  assert.ok(f.calls.every(call => call.at(-1) === "60"));
  f.calls.length = 0;
  await f.allowAuth("login", "operator");
  assert.ok(f.calls.every(call => call.at(-1) === "900"));
});

test("production authentication and administration fail closed without Redis", async () => {
  const f = fixture({ production: true });
  assert.equal(await f.allowAuth("login", "operator"), false);
  assert.equal(await f.allowAuth("admin-write", "operator"), false);
});
