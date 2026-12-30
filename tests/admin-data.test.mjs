import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const exports = {};
const js = ts.transpileModule(fs.readFileSync("src/lib/admin/data.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
vm.runInNewContext(js, { exports, require: name => { if (name === "server-only") return {}; throw Error(name); } });
const totals = { total_registered_users: 2, active_users: 1, suspended_users: 1, total_banks: 3, total_transactions: 9 };

test("overview exposes only the fixed aggregate allowlist and fails instead of showing fake zeroes", async () => {
  const client = { rpc: async name => ({ data: name === "admin_platform_overview" ? { ...totals, amount: "Private" } : [{ month: "2026-12-01", registrations: "2", balance: "Private" }], error: null }) };
  const result = await exports.loadOverview(client);
  assert.equal(JSON.stringify(result.overview), JSON.stringify(totals));
  assert.equal(JSON.stringify(result.growth), JSON.stringify([{ month: "2026-12-01", registrations: 2 }]));
  await assert.rejects(exports.loadOverview({ rpc: async () => ({ data: null, error: {} }) }), /unavailable/);
  await assert.rejects(exports.loadOverview({ rpc: async name => ({ data: name === "admin_platform_overview" ? { ...totals, total_transactions: "9007199254740999" } : [] }) }), /Invalid platform count/);
});

test("user data is paginated through the identity-only RPC and strips unexpected financial fields", async () => {
  const calls = [];
  const client = { rpc: async (name, args) => { calls.push([name, args]); return { data: [{ user_id: "uid", full_name: "Member", username: "member", email: "member@example.invalid", phone: "+919876543210", role: "USER", status: "ACTIVE", registered_at: "2026-12-01T00:00:00Z", email_verified: true, total_count: "30", balance: "Private", earnings: "Private" }], error: null }; } };
  const result = await exports.loadUsers(client, { search: "member", role: "USER", status: "ACTIVE", page: 2 });
  assert.equal(calls[0][0], "admin_list_users_with_phone");
  assert.equal(result[0].phone, "+919876543210");
  assert.equal(calls[0][1].p_offset, 20);
  assert.equal(calls[0][1].p_limit, 20);
  assert.equal(result[0].total_count, 30);
  assert.equal("balance" in result[0], false);
  assert.equal("earnings" in result[0], false);
});


test("missing phone RPC falls back only for an unapplied migration, never for denied access", async () => {
  const calls = [];
  const client = { rpc: async name => { calls.push(name); return name === "admin_list_users_with_phone" ? { error: { code: "PGRST202" } } : { data: [], error: null }; } };
  const filters = { search: "", role: "", status: "", page: 1 };
  assert.equal((await exports.loadUsers(client, filters)).length, 0);
  assert.deepEqual(calls, ["admin_list_users_with_phone", "admin_list_users"]);
  let deniedCalls = 0;
  await assert.rejects(exports.loadUsers({ rpc: async () => { deniedCalls++; return { error: { code: "42501" } }; } }, filters), /unavailable/);
  assert.equal(deniedCalls, 1);
});

test("activity is a separate summary and fails closed on denied or malformed reads", async () => {
  const filters = { search: "member", status: "ACTIVE", role: "", page: 2 };
  const row = { user_id: "id", full_name: "Member", email: null, status: "ACTIVE", total_count: "24",
    wallet_count: "2", transaction_count: "7", balance: "9007199254740993.15", activity: "private" };
  const result = await exports.loadWalletActivity({ rpc: async (name, args) => {
    assert.equal(name, "admin_wallet_activity");
    assert.equal(args.p_offset, 20);
    assert.equal(args.p_status, "ACTIVE");
    return { data: [row] };
  } }, filters);
  assert.equal(result[0].balance, row.balance);
  assert.equal(result[0].wallet_count, 2);
  assert.equal("activity" in result[0], false);
  const load = response => exports.loadWalletActivity({ rpc: async () => response }, filters);
  assert.equal(await load({ error: { code: "PGRST202" } }), null);
  await assert.rejects(load({ error: { code: "42501" } }), /unavailable/);
  await assert.rejects(load({ data: [{ ...row, balance: "1.234" }] }), /Invalid/);
});
