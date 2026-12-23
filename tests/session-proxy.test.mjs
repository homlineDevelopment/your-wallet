import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function fixture(refresh = false) {
  const calls = [];
  const request = { cookies: new Map([["session", "old"]]) };
  request.cookies.getAll = () => [...request.cookies].map(([name, value]) => ({ name, value }));
  const dependencies = {
    "./config": { getSupabaseConfig: () => ({ url: "https://example.invalid", publishableKey: "public" }) },
    "next/server": { NextResponse: { next: () => ({ cookies: new Map(), headers: new Map() }) } },
    "@supabase/ssr": { createServerClient: (_url, _key, { cookies }) => ({ auth: {
      getClaims: () => { throw Error("Proxy must not duplicate the protected page's identity verification"); },
      getSession: async () => {
        calls.push("refresh-session");
        assert.equal(cookies.getAll()[0].value, "old");
        if (refresh) cookies.setAll([{ name: "session", value: "new", options: { httpOnly: true } }], { "Cache-Control": "private, no-store" });
        return { data: { session: null }, error: null };
      },
    } }) },
  };
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync("src/lib/supabase/proxy.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(js, { exports, require: name => {
    if (!(name in dependencies)) throw Error(name);
    return dependencies[name];
  } });
  return { calls, request, update: () => exports.updateSession(request) };
}

test("proxy refreshes session storage without duplicating page identity verification", async () => {
  const f = fixture();
  const response = await f.update();
  assert.deepEqual(f.calls, ["refresh-session"]);
  assert.equal(response.cookies.size, 0);
});

test("refreshed cookies reach both the protected page and browser with private cache headers", async () => {
  const f = fixture(true);
  const response = await f.update();
  assert.equal(f.request.cookies.get("session"), "new");
  assert.equal(response.cookies.get("session"), "new");
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
});
