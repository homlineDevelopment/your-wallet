import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const actor = "aaaaaaaa-0000-4000-8000-000000000001";
const member = "bbbbbbbb-0000-4000-8000-000000000002";
function load(path, dependencies) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(js, { exports, require: name => { if (!(name in dependencies)) throw Error(name); return dependencies[name]; } });
  return exports;
}
const validation = load("src/lib/auth/validation.ts", {});
function fixture({ missingProfile = false, denied = false, limited = false, rpcError = false, authError = false, changedIdentity = false, access = { role: "ADMIN", status: "ACTIVE" } } = {}) {
  const calls = [];
  const user = { id: actor, email: "operator@example.invalid", email_confirmed_at: "verified" };
  const query = { update: values => { calls.push(["update", values]); return query; }, eq: (column, value) => { calls.push(["eq", column, value]); return query; }, select: () => query,
    maybeSingle: async () => ({ data: missingProfile ? null : { user_id: actor }, error: null }) };
  const supabase = { rpc: async (name, args) => { calls.push(["rpc", name, args]); return { error: rpcError ? {} : null }; },
    from: name => { calls.push(["table", name]); return query; }, auth: {
      getUser: async () => { calls.push(["identity"]); return { data: { user }, error: null }; },
      signInWithPassword: async () => { calls.push(["reauth"]); return { error: authError ? {} : null, data: { user: { id: changedIdentity ? member : actor } } }; },
      updateUser: async () => { calls.push(["password-update"]); return { error: null }; },
    } };
  const actions = load("src/app/admin/actions.ts", {
    "next/cache": { revalidatePath: path => calls.push(["revalidate", path]) },
    "@/lib/auth/roles": { requireAdmin: async () => { calls.push(["guard"]); if (denied) throw { redirect: "/login" }; return { user, supabase }; }, readAccountAccess: async () => access },
    "@/lib/auth/rate-limit": { allowAuth: async name => { calls.push(["limit", name]); return !limited; } },
    "@/lib/auth/validation": validation,
    "@/lib/finance/validation": { validUuid: value => typeof value === "string" && /^[0-9a-f-]{36}$/.test(value) },
    "@/lib/auth/profile": { ensureProfile: async () => { calls.push(["recover"]); missingProfile = false; return true; } },
  });
  return { actions, calls };
}
const statusInput = { userId: member, status: "SUSPENDED", reason: "Review required" };

test("every admin action authorizes on the server before touching data or Auth", async () => {
  for (const [name, input] of [["changeAccountStatus", statusInput], ["saveAdminProfile", { fullName: "Operator", username: "operator" }],
    ["changeAdminPassword", { current: "CurrentPass1!", password: "NextStrongPass1!", confirm: "NextStrongPass1!" }]]) {
    const f = fixture({ denied: true });
    await assert.rejects(f.actions[name](input), error => error.redirect === "/login");
    assert.deepEqual(f.calls, [["guard"]]);
  }
});

test("status action rejects self changes, invalid values and exhausted limits before RPC", async () => {
  for (const input of [{ ...statusInput, userId: actor }, { ...statusInput, reason: " " }, { ...statusInput, status: "ADMIN" }]) {
    const f = fixture();
    assert.equal((await f.actions.changeAccountStatus(input)).ok, false);
    assert.equal(f.calls.some(call => call[0] === "rpc"), false);
  }
  const f = fixture({ limited: true });
  assert.equal((await f.actions.changeAccountStatus(statusInput)).ok, false);
  assert.equal(f.calls.some(call => call[0] === "rpc"), false);
});

test("status writes use the narrow RPC and never accept actor or role metadata", async () => {
  const f = fixture();
  assert.equal((await f.actions.changeAccountStatus({ ...statusInput, actorId: member, role: "ADMIN" })).ok, true);
  assert.equal(JSON.stringify(f.calls.find(call => call[0] === "rpc")), JSON.stringify(["rpc", "admin_set_user_status", { p_user_id: member, p_status: "SUSPENDED", p_reason: "Review required" }]));
  assert.ok(f.calls.some(call => call[0] === "revalidate"));
  const failure = fixture({ rpcError: true });
  assert.equal((await failure.actions.changeAccountStatus(statusInput)).ok, false);
  assert.equal(failure.calls.some(call => call[0] === "revalidate"), false);
});

test("settings only update allowlisted fields on the current administrator's own profile", async () => {
  const f = fixture();
  assert.equal((await f.actions.saveAdminProfile({ fullName: "Operator", username: "operator", user_id: member, role: "ADMIN", status: "ACTIVE" })).ok, true);
  assert.equal(JSON.stringify(f.calls.find(call => call[0] === "update")[1]), JSON.stringify({ full_name: "Operator", username: "operator" }));
  assert.ok(f.calls.some(call => call[0] === "eq" && call[1] === "user_id" && call[2] === actor));
});

test("password changes require reauthentication and a fresh active ADMIN check", async () => {
  const input = { current: "CurrentPass1!", password: "NextStrongPass1!", confirm: "NextStrongPass1!" };
  for (const options of [{ authError: true }, { changedIdentity: true }, { limited: true }, { access: { role: "USER", status: "ACTIVE" } }, { access: { role: "ADMIN", status: "SUSPENDED" } }]) {
    const f = fixture(options);
    assert.equal((await f.actions.changeAdminPassword(input)).ok, false);
    assert.equal(f.calls.some(call => call[0] === "password-update"), false);
  }
  const f = fixture();
  assert.equal((await f.actions.changeAdminPassword(input)).ok, true);
  assert.ok(f.calls.findIndex(call => call[0] === "reauth") < f.calls.findIndex(call => call[0] === "password-update"));
});

test("admin profile uses one update and only recovers a missing profile", async () => {
  for (const missingProfile of [false, true]) {
    const f = fixture({ missingProfile });
    const result = await f.actions.saveAdminProfile({ fullName: "Operator", username: "operator" });
    assert.equal(result.ok, true);
    const reads = f.calls.map(([name]) => name).filter(name => ["identity", "recover", "update"].includes(name));
    assert.deepEqual(reads, missingProfile ? ["update", "identity", "recover", "update"] : ["update"]);
  }
});
