import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function fixture({ role = "USER", status = "ACTIVE", verified = true, anonymous = false, signedIn = true, authError = false, roleError = false } = {}) {
  const queries = [];
  const user = signedIn ? { id: "owner", email_confirmed_at: verified ? "verified" : null, is_anonymous: anonymous,
    user_metadata: { role: "ADMIN" }, app_metadata: { role: "ADMIN" } } : null;
  const supabase = {
    auth: { getClaims: async () => ({ data: user ? { claims: { sub: user.id, role: "authenticated", is_anonymous: anonymous, user_metadata: user.user_metadata } } : null, error: authError ? {} : null }) },
    rpc(name) { queries.push(name); return { maybeSingle: async () => ({ data: role === null || !verified || !signedIn || anonymous ? null : { role, status }, error: roleError ? {} : null }) }; },
  };
  const exports = {};
  const dependencies = { "server-only": {}, react: { cache: callback => callback }, "next/navigation": { redirect: path => { throw { redirect: path }; } },
    "@/lib/supabase/server": { createClient: async () => supabase } };
  const js = ts.transpileModule(fs.readFileSync("src/lib/auth/roles.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(js, { exports, require: name => { if (!(name in dependencies)) throw Error(name); return dependencies[name]; } });
  return { ...exports, supabase, user, queries, setRole: value => { role = value; } };
}

test("admin guard rejects signed-out, anonymous and invalid signatures before database reads", async () => {
  for (const options of [{ signedIn: false }, { anonymous: true }, { authError: true }]) {
    const f = fixture(options);
    await assert.rejects(f.requireAdmin(), error => error.redirect === "/login");
    assert.equal(f.queries.length, 0);
  }
});

test("the live database check rejects an unverified account even with a signed token", async () => {
  await assert.rejects(fixture({ verified: false }).requireAdmin(), /Unable to verify account permissions/);
});

test("USER cannot enter admin routes even with forged metadata claims", async () => {
  const f = fixture();
  await assert.rejects(f.requireAdmin(), error => error.redirect === "/dashboard");
  assert.deepEqual(f.queries, ["current_account_access"]);
});

test("only the current database ADMIN role authorizes admin operations", async () => {
  const f = fixture({ role: "ADMIN" });
  assert.equal((await f.requireAdmin()).user.id, f.user.id);
  assert.equal((await f.requireAdmin()).supabase, f.supabase);
  assert.equal(f.queries.length, 2); // Each test call models a separate server request.
});

test("missing, invalid and unreadable role rows fail closed", async () => {
  for (const options of [{ role: null }, { role: "admin" }, { role: "SUPERADMIN" }, { roleError: true }]) {
    await assert.rejects(fixture(options).requireAdmin(), /Unable to verify account permissions/);
  }
});

test("an already-authenticated admin loses authorization on the next check after demotion", async () => {
  const f = fixture({ role: "ADMIN" });
  await f.requireAdmin();
  f.setRole("USER");
  await assert.rejects(f.requireAdmin(), error => error.redirect === "/dashboard");
});

test("suspension blocks user and admin server guards even with otherwise valid sessions", async () => {
  for (const role of ["USER", "ADMIN"]) {
    const f = fixture({ role, status: "SUSPENDED" });
    await assert.rejects(f.requireActiveAccount(), error => error.redirect === "/account-unavailable");
    await assert.rejects(f.requireAdmin(), error => error.redirect === "/account-unavailable");
  }
});
