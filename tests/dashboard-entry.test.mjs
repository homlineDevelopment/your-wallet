import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function fixture({ wallet, role = "USER", blocked, profile = true, profileError = false, recoverable = true, identityError = false } = {}) {
  const calls = [];
  const user = { id: "owner", email: "owner@example.com" };
  const supabase = {
    auth: { getUser: async () => {
      calls.push("auth-user");
      return { data: { user: { ...user, email_confirmed_at: "verified", user_metadata: { full_name: "Owner" } } }, error: identityError ? {} : null };
    } },
    from(table) {
      calls.push(table);
      const result = table === "profiles" ? { data: profile ? { full_name: "Owner", username: "owner", age_at_reference: null, age_reference_date: null } : null, error: profileError ? {} : null } : { data: [], error: null };
      const query = {
        select: () => query, eq: () => query, is: () => query, order: () => query,
        maybeSingle: async () => table === "banks" && wallet ? wallet() : result,
        then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
      };
      return query;
    },
  };
  const exports = {};
  const jsx = (type, props) => ({ type, props });
  const dependencies = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "next/navigation": { redirect: redirect => { throw { redirect }; } },
    "@/lib/auth/roles": { loadUserPageData: async read => {
      calls.push("guard");
      if (blocked) throw { redirect: blocked };
      if (role !== "USER") throw { redirect: "/admin/dashboard" };
      return { supabase, user, role, data: await read({ supabase, user }) };
    } },
    "@/lib/auth/profile": { ensureProfile: async (_client, identity) => {
      calls.push("recover-profile");
      assert.equal(identity.id, user.id);
      return recoverable;
    } },
    "@/lib/finance/money": { indianToday: () => "2026-12-15" },
    "@/lib/finance/report": { estimatedBirthDate: () => null },
    "@/lib/finance/validation": { validUuid: id => id === "wallet" },
    "@/lib/finance/data": {
      loadWalletRows: async (client, owner, id) => {
        assert.equal(client, supabase);
        assert.equal(owner, user.id);
        calls.push("history:" + id);
        return [];
      },
      snapshotFromRows: () => { calls.push("snapshot"); return { count: 0 }; },
    },
    "next/link": { default: "link" },
    "@/components/banks/MyBanks": { default: "wallets" },
    "@/components/banks/BankHeader": { default: "header" },
    "@/components/finance/BankWorkspace": { default: "workspace" },
  };
  const js = ts.transpileModule(fs.readFileSync("src/app/dashboard/page.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(js, { exports, require: name => {
    if (!(name in dependencies)) throw Error(name);
    return dependencies[name];
  } });
  return { calls, enter: (params = {}) => exports.default({ searchParams: Promise.resolve(params) }) };
}

test("existing accounts enter wallets without another Auth lookup or profile write", async () => {
  const f = fixture();
  assert.equal((await f.enter()).type, "wallets");
  assert.deepEqual(f.calls, ["guard", "profiles", "banks"]);
});

test("dashboard guard failures prevent rendering or missing-profile recovery", async () => {
  for (const blocked of ["/login", "/account-unavailable"]) {
    const f = fixture({ blocked, profile: false });
    await assert.rejects(f.enter(), e => e.redirect === blocked);
    assert.deepEqual(f.calls, ["guard"]);
  }
});

test("database-authorized admins route to the independently guarded admin dashboard", async () => {
  const f = fixture({ role: "ADMIN", profile: false });
  await assert.rejects(f.enter(), e => e.redirect === "/admin/dashboard");
  assert.deepEqual(f.calls, ["guard"]);
});

test("only missing profiles invoke recovery and unrecoverable profiles require completion", async () => {
  for (const recoverable of [true, false]) {
    const f = fixture({ profile: false, recoverable });
    await assert.rejects(f.enter(), e => e.redirect === (recoverable ? "/dashboard" : "/auth/complete-profile"));
    assert.deepEqual(f.calls, ["guard", "profiles", "banks", "auth-user", "recover-profile"]);
  }
});

test("profile read and identity failures never create profiles or expose wallet content", async () => {
  const failedRead = fixture({ profileError: true });
  await assert.rejects(failedRead.enter(), /Unable to load your profile/);
  assert.equal(failedRead.calls.includes("recover-profile"), false);
  const failedIdentity = fixture({ profile: false, identityError: true });
  await assert.rejects(failedIdentity.enter(), e => e.redirect === "/login");
  assert.equal(failedIdentity.calls.includes("recover-profile"), false);
});

test("wallet history starts before metadata resolves and stays hidden for unavailable wallets", async () => {
  for (const available of [true, false]) {
    const pending = Promise.withResolvers();
    const f = fixture({ wallet: () => pending.promise });
    const page = f.enter({ bank: "wallet" });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(f.calls, ["guard", "profiles", "banks", "history:wallet"]);
    pending.resolve({ data: available ? { id: "wallet" } : null, error: null });
    const view = await page;
    assert.equal(view.type === "workspace", available);
    assert.equal(f.calls.includes("snapshot"), available);
  }
});
