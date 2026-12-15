import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
function load(file, mocks = {}) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(js, { exports, process, URL, require: name => { if (name in mocks) return mocks[name]; throw Error(name); } });
  return exports;
}
const validation = load("src/lib/auth/validation.ts");
test("server validation rejects malformed, oversized and privileged-shaped input", () => {
  assert.equal(validation.validProfile("Alice", "alice_1"), true);
  for (const username of ["Admin", "a", "abc-def", "a".repeat(31), { role: "admin" }]) assert.equal(validation.validProfile("Alice", username), false);
  assert.equal(validation.validProfile("x".repeat(121), "alice"), false);
  assert.equal(validation.validEmail("a@example.com"), true);
  assert.equal(validation.validEmail("a@b"), false);
  for (const value of ["abcdef", "123456", "StrongPass1!", "abcdefgh", "12345678", "NOLOWERCASE", "x".repeat(128)]) assert.equal(validation.validPassword(value), true);
  for (const value of ["short", "x".repeat(5), "x".repeat(129), null]) assert.equal(validation.validPassword(value), false);
});
function fixture({ profile = true, verified = true, limited = false, resolved = true, authError = false, role = "USER", roleError = false, status = "ACTIVE", signupSession = false, profileError = false, roleGate } = {}) {
  const calls = [];
  const user = { id: "user-id", email_confirmed_at: verified ? "date" : null, is_anonymous: false };
  const supabase = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => {
    calls.push(["profile-read"]);
    return { data: profile ? { user_id: user.id } : null, error: profileError ? {} : null };
  } }) }) }), auth: {
    signInWithPassword: async value => { calls.push(["password", value]); return { data: { user, session: {} }, error: authError ? {} : null }; },
    signOut: async () => { calls.push(["logout"]); return { error: null }; },
    signUp: async value => { calls.push(["signup", value]); return { data: { user, session: signupSession ? {} : null }, error: authError ? {} : null }; },
  } };
  const actions = load("src/app/auth/actions.ts", {
    "next/navigation": { redirect: path => { throw { redirect: path }; } },
    "@/lib/supabase/server": { createClient: async () => supabase },
    "@/lib/supabase/admin": { createAdminClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: resolved ? { user_id: user.id } : null }) }) }) }), auth: { admin: { getUserById: async () => ({ data: { user: { email: "private@example.com" } } }) } } }) },
    "@/lib/auth/rate-limit": { allowAuth: async () => !limited },
    "@/lib/auth/validation": validation,
    "@/lib/auth/profile": { ensureProfile: async () => { calls.push(["profile"]); if (profileError) throw Error("Unavailable"); return profile; } },
    "@/lib/auth/roles": { readAccountAccess: async () => { calls.push(["role"]); if (roleGate) await roleGate; if (roleError) throw new Error("Unavailable"); return { role, status }; } },
  });
  return { actions, calls };
}
test("username email stays server-side and successful login redirects", async () => {
  const { actions, calls } = fixture();
  await assert.rejects(actions.login({ identifier: "alice", password: "StrongPass1!" }), e => e.redirect === "/dashboard");
  assert.equal(calls[0][1].email, "private@example.com");
});
test("unknown usernames cannot authenticate even if dummy email has an account", async () => {
  const { actions, calls } = fixture({ resolved: false });
  const result = await actions.login({ identifier: "missing", password: "StrongPass1!" });
  assert.match(result.message, /Unable to sign in/);
  assert.ok(calls.some(c => c[0] === "logout"));
});
test("unverified and invalid-password logins receive the same generic error", async () => {
  const a = await fixture({ verified: false }).actions.login({ identifier: "alice", password: "StrongPass1!" });
  const b = await fixture({ authError: true }).actions.login({ identifier: "alice", password: "StrongPass1!" });
  assert.equal(a.message, b.message);
});
test("rate limits stop credentials before Supabase lookup or password calls", async () => {
  const { actions, calls } = fixture({ limited: true });
  assert.match((await actions.login({ identifier: "alice", password: "StrongPass1!" })).message, /Unable/);
  assert.equal(calls.length, 0);
});
test("verified users with missing or conflicting profiles can finish setup", async () => {
  await assert.rejects(fixture({ profile: false }).actions.login({ identifier: "a@example.com", password: "StrongPass1!" }), e => e.redirect === "/auth/complete-profile");
});
test("registration allowlists metadata without copying browser roles", async () => {
  const { actions, calls } = fixture();
  await actions.register({ fullName: " Alice ", username: { role: "admin" }, email: "A@example.com", password: "abcdefgh", confirm: "abcdefgh", role: "admin" });
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0][1].options.data)), { full_name: "Alice" });
  assert.equal(calls[0][1].email, "a@example.com");
  assert.equal(calls.length, 1);
});

test("a retriable profile failure does not misreport a successfully created Auth account", async () => {
  for (const options of [{ profile: false }, { profileError: true }]) {
    const f = fixture({ ...options, signupSession: true });
    const result = await f.actions.register({ fullName: "Alice", email: "a@example.com", password: "abcdef", confirm: "abcdef" });
    assert.equal(result.ok, true);
    assert.deepEqual(f.calls.map(c => c[0]), ["signup", "profile", "logout"]);
  }
});

test("auto-confirmed signup returns to sign-in without retaining the automatic session", async () => {
  const f = fixture({ signupSession: true });
  const result = await f.actions.register({ fullName: "Alice", email: "a@example.com", password: "abcdef", confirm: "abcdef" });
  assert.equal(result.ok, true);
  assert.match(result.message, /Account created.*sign in/);
  assert.doesNotMatch(result.message, /verify|verification|inbox/);
  assert.deepEqual(f.calls.map(c => c[0]), ["signup", "profile", "logout"]);
});

test("email-only registration works without username and rejects short or mismatched passwords", async () => {
  const input = { fullName: "Alice", email: "a@example.com", password: "123456", confirm: "123456" };
  const f = fixture();
  const result = await f.actions.register(input);
  assert.equal(result.ok, true);
  assert.match(result.message, /Account created.*sign in/);
  assert.equal(f.calls.length, 1);
  for (const bad of [{ password: "short", confirm: "short" }, { confirm: "different" }]) {
    const rejected = fixture();
    await rejected.actions.register({ ...input, ...bad });
    assert.equal(rejected.calls.length, 0);
  }
});

test("signup failures never claim that an account was created", async () => {
  const input = { fullName: "Alice", email: "a@example.com", password: "abcdef", confirm: "abcdef" };
  for (const options of [{ authError: true }, { limited: true }]) {
    const result = await fixture(options).actions.register(input);
    assert.equal(result.ok, false);
    assert.doesNotMatch(result.message, /Account created/);
  }
});

test("verified email accounts get a valid internal profile handle without choosing a username", async () => {
  const inserts = [];
  const supabase = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
    insert: async row => { inserts.push(row); return { error: null }; } }) };
  const { ensureProfile } = load("src/lib/auth/profile.ts", { "server-only": {}, "./validation": validation });
  const user = { id: "12345678-1234-4234-8234-123456789abc", email: "a@example.com", email_confirmed_at: "date", user_metadata: { full_name: "Alice", username: "already_taken" } };
  assert.equal(await ensureProfile(supabase, user), true);
  assert.equal(inserts[0].user_id, user.id);
  assert.equal(validation.validProfile(inserts[0].full_name, inserts[0].username), true);
  assert.notEqual(inserts[0].username, "already_taken");
  const existing = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { user_id: user.id } }) }) }) }) };
  assert.equal(await ensureProfile(existing, user), true);
  assert.equal(inserts.length, 1);
  assert.equal(await ensureProfile(supabase, { ...user, email_confirmed_at: null }), false);
  assert.equal(inserts.length, 1);
});

test("admin login uses the same username/email flow and redirects only from the database role", async () => {
  for (const identifier of ["alice", "a@example.com"]) {
    const f = fixture({ role: "ADMIN", profile: false });
    await assert.rejects(f.actions.login({ identifier, password: "StrongPass1!" }), e => e.redirect === "/admin/dashboard");
    assert.ok(f.calls.some(call => call[0] === "password"));
    assert.ok(f.calls.some(call => call[0] === "role"));
  }
});

test("injected login role does not elevate a USER and a failed role lookup fails closed", async () => {
  await assert.rejects(fixture().actions.login({ identifier: "alice", password: "StrongPass1!", role: "ADMIN" }), e => e.redirect === "/dashboard");
  assert.match((await fixture({ roleError: true }).actions.login({ identifier: "alice", password: "StrongPass1!" })).message, /Unable to sign in/);
  const f = fixture({ verified: false, role: "ADMIN" });
  assert.match((await f.actions.login({ identifier: "alice", password: "StrongPass1!" })).message, /Unable to sign in/);
  assert.equal(f.calls.some(call => call[0] === "role"), false);
});

test("logout clears the existing local session and redirects to the common login", async () => {
  const f = fixture({ role: "ADMIN" });
  await assert.rejects(f.actions.logout(), e => e.redirect === "/login");
  assert.ok(f.calls.some(call => call[0] === "logout"));
});

test("suspended users and admins cannot enter either dashboard after a valid password", async () => {
  for (const role of ["USER", "ADMIN"]) {
    await assert.rejects(fixture({ role, status: "SUSPENDED" }).actions.login({ identifier: "alice", password: "StrongPass1!" }), e => e.redirect === "/account-unavailable");
  }
});

test("login reads the existing profile while permissions are still pending", async () => {
  let release;
  const roleGate = new Promise(resolve => { release = resolve; });
  const f = fixture({ roleGate });
  const result = assert.rejects(f.actions.login({ identifier: "a@example.com", password: "StrongPass1!" }), e => e.redirect === "/dashboard");
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(f.calls.some(call => call[0] === "role"));
    assert.ok(f.calls.some(call => call[0] === "profile-read"));
    assert.equal(f.calls.some(call => call[0] === "profile"), false);
  } finally { release(); }
  await result;
});

test("profile read failures fail closed and blocked accounts never create profiles", async () => {
  assert.match((await fixture({ profileError: true }).actions.login({ identifier: "a@example.com", password: "StrongPass1!" })).message, /Unable to sign in/);
  for (const options of [{ role: "ADMIN" }, { status: "SUSPENDED" }]) {
    const f = fixture({ ...options, profile: false });
    await assert.rejects(f.actions.login({ identifier: "a@example.com", password: "StrongPass1!" }), e => e.redirect === (options.role === "ADMIN" ? "/admin/dashboard" : "/account-unavailable"));
    assert.equal(f.calls.some(call => call[0] === "profile"), false);
  }
});
