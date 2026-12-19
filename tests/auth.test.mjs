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
const phoneValidation = load("src/lib/auth/phone.ts");
test("server validation rejects malformed, oversized and privileged-shaped input", () => {
  assert.equal(validation.validProfile("Alice", "alice_1"), true);
  for (const username of ["Admin", "a", "abc-def", "a".repeat(31), { role: "admin" }]) assert.equal(validation.validProfile("Alice", username), false);
  assert.equal(validation.validProfile("x".repeat(121), "alice"), false);
  assert.equal(validation.validEmail("a@example.com"), true);
  assert.equal(validation.validEmail("a@b"), false);
  for (const value of ["abcdef", "123456", "StrongPass1!", "abcdefgh", "12345678", "NOLOWERCASE", "x".repeat(128)]) assert.equal(validation.validPassword(value), true);
  for (const value of ["short", "x".repeat(5), "x".repeat(129), null]) assert.equal(validation.validPassword(value), false);
});
function fixture({ profile = true, verified = true, limited = false, resolved = true, authError = false, role = "USER", roleError = false, status = "ACTIVE", signupSession = false, profileError = false, phoneResolved = true, phoneLookupError = false } = {}) {
  const calls = [];
  const lookups = [];
  const user = { id: "user-id", email_confirmed_at: verified ? "date" : null, is_anonymous: false };
  const supabase = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => {
    calls.push(["profile-read"]);
    return { data: profile ? { user_id: user.id } : null, error: profileError ? {} : null };
  } }) }) }), auth: {
    signInWithPassword: async value => { calls.push(["password", value]); return { data: { user, session: {} }, error: authError ? {} : null }; },
    signOut: async () => { calls.push(["logout"]); return { error: null }; },
    signUp: async value => { calls.push(["signup", value]); return { data: { user, session: signupSession ? {} : null }, error: authError ? {} : null }; },
  } };
  let loginLookup = false;
  const actions = load("src/app/auth/actions.ts", {
    "next/navigation": { redirect: path => { throw { redirect: path }; } },
    "@/lib/supabase/server": { createClient: async () => supabase },
    "@/lib/supabase/admin": { createAdminClient: () => ({ rpc: async (_name, args) => { lookups.push(args.p_phone); return { data: args.p_phone && phoneResolved && _name === "resolve_phone_login" && loginLookup ? "private@example.com" : null, error: phoneLookupError ? { code: typeof phoneLookupError === "string" ? phoneLookupError : "XX000" } : null }; }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: resolved ? { user_id: user.id } : null }) }) }) }), auth: { admin: { getUserById: async () => ({ data: { user: { email: "private@example.com" } } }) } } }) },
    "@/lib/auth/rate-limit": { allowAuth: async action => { loginLookup = action === "login"; return !limited; } },
    "@/lib/auth/validation": validation,
    "@/lib/auth/phone": phoneValidation,
    "@/lib/auth/profile": { ensureProfile: async () => { calls.push(["profile"]); if (profileError) throw Error("Unavailable"); return profile; } },
    "@/lib/auth/roles": { readAccountAccess: async () => { calls.push(["role"]); if (roleError) throw new Error("Unavailable"); return { role, status }; } },
  });
  return { actions, calls, lookups };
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
test("verified users enter the protected dashboard for profile recovery", async () => {
  await assert.rejects(fixture({ profile: false }).actions.login({ identifier: "a@example.com", password: "StrongPass1!" }), e => e.redirect === "/dashboard");
});
test("registration allowlists metadata without copying browser roles", async () => {
  const { actions, calls } = fixture();
  await actions.register({ phone: "98765 43210", fullName: " Alice ", username: { role: "admin" }, email: "A@example.com", password: "abcdefgh", confirm: "abcdefgh", role: "admin" });
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0][1].options.data)), { full_name: "Alice", phone: "+919876543210" });
  assert.equal(calls[0][1].email, "a@example.com");
  assert.equal(calls.length, 1);
});

test("signup sessions go directly to the protected dashboard even when profile setup needs retry", async () => {
  for (const options of [{}, { profile: false }, { profileError: true }]) {
    const f = fixture({ ...options, signupSession: true });
    await assert.rejects(f.actions.register({ phone: "+919876543210", fullName: "Alice", email: "a@example.com", password: "abcdef", confirm: "abcdef" }), e => e.redirect === "/dashboard");
    assert.deepEqual(f.calls.map(c => c[0]), ["signup", "profile"]);
  }
});

test("signup without a verified session asks for confirmation and never creates a password login request", async () => {
  const input = { phone: "+919876543210", fullName: "Alice", email: "a@example.com", password: "abcdef", confirm: "abcdef" };
  const noSession = fixture();
  assert.match((await noSession.actions.register(input)).message, /Check your email/);
  assert.deepEqual(noSession.calls.map(c => c[0]), ["signup"]);
  const unverified = fixture({ signupSession: true, verified: false });
  assert.match((await unverified.actions.register(input)).message, /Check your email/);
  assert.deepEqual(unverified.calls.map(c => c[0]), ["signup", "logout"]);
});

test("email-and-phone registration works without username and rejects short or mismatched passwords", async () => {
  const input = { phone: "+919876543210", fullName: "Alice", email: "a@example.com", password: "123456", confirm: "123456" };
  const f = fixture();
  const result = await f.actions.register(input);
  assert.equal(result.ok, true);
  assert.match(result.message, /Account created.*Check your email/);
  assert.equal(f.calls.length, 1);
  for (const bad of [{ password: "short", confirm: "short" }, { confirm: "different" }]) {
    const rejected = fixture();
    await rejected.actions.register({ ...input, ...bad });
    assert.equal(rejected.calls.length, 0);
  }
});

test("signup failures never claim that an account was created", async () => {
  const input = { phone: "+919876543210", fullName: "Alice", email: "a@example.com", password: "abcdef", confirm: "abcdef" };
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

test("admin login uses the same credentials and enters the guarded dashboard for routing", async () => {
  for (const identifier of ["alice", "a@example.com"]) {
    const f = fixture({ role: "ADMIN", profile: false });
    await assert.rejects(f.actions.login({ identifier, password: "StrongPass1!" }), e => e.redirect === "/dashboard");
    assert.ok(f.calls.some(call => call[0] === "password"));
    assert.equal(f.calls.some(call => call[0] === "role"), false);
  }
});

test("injected login roles cannot bypass the protected entry and unverified users are denied", async () => {
  await assert.rejects(fixture().actions.login({ identifier: "alice", password: "StrongPass1!", role: "ADMIN" }), e => e.redirect === "/dashboard");
  const f = fixture({ verified: false, role: "ADMIN" });
  assert.match((await f.actions.login({ identifier: "alice", password: "StrongPass1!" })).message, /Unable to sign in/);
  assert.equal(f.calls.some(call => call[0] === "role"), false);
});

test("logout clears the existing local session and redirects to the common login", async () => {
  const f = fixture({ role: "ADMIN" });
  await assert.rejects(f.actions.logout(), e => e.redirect === "/login");
  assert.ok(f.calls.some(call => call[0] === "logout"));
});

test("successful email login does not repeat permissions or profile queries before the protected entry", async () => {
  for (const options of [{}, { role: "ADMIN" }, { status: "SUSPENDED" }, { roleError: true }, { profile: false }, { profileError: true }]) {
    const f = fixture(options);
    await assert.rejects(f.actions.login({ identifier: "a@example.com", password: "StrongPass1!" }), e => e.redirect === "/dashboard");
    assert.deepEqual(f.calls.map(call => call[0]), ["password"]);
    assert.equal(f.lookups.length, 0);
  }
});

test("phone formats normalize to a single indexed lookup and the same password login", async () => {
  for (const identifier of ["98765 43210", "+91 98765 43210", "919876543210", "(98765) 43210"]) {
    const f = fixture();
    await assert.rejects(f.actions.login({ identifier, password: "abcdef" }), e => e.redirect === "/dashboard");
    assert.deepEqual(f.lookups, ["+919876543210"]);
    assert.deepEqual(f.calls.map(c => c[0]), ["password"]);
    assert.equal(f.calls[0][1].email, "private@example.com");
  }
});
test("unknown phones cannot authenticate through the dummy email and lookup failures fail closed", async () => {
  const unknown = fixture({ phoneResolved: false });
  assert.match((await unknown.actions.login({ identifier: "9876543210", password: "abcdef" })).message,/Unable/);
  assert.ok(unknown.calls.some(c=>c[0]==='logout'));
  const failed = fixture({ phoneLookupError: true });
  assert.match((await failed.actions.login({ identifier: "9876543210", password: "abcdef" })).message,/Unable/);
  assert.equal(failed.calls.length,0);
  const limited = fixture({ limited: true });
  await limited.actions.login({ identifier: "9876543210", password: "abcdef" });
  assert.equal(limited.lookups.length,0);
});
test("registration requires a phone, rejects lookup outages, and preserves email signup before activation", async () => {
  const input = { fullName: "Alice", email: "a@example.com", phone: "9876543210", password: "abcdef", confirm: "abcdef" };
  for (const phone of ["", "abc", "++919876543210", null]) {
    const f = fixture(); assert.equal((await f.actions.register({ ...input, phone })).ok,false); assert.equal(f.calls.length,0);
  }
  const missing = fixture({ phoneLookupError: true });
  assert.equal((await missing.actions.register(input)).ok,false);assert.equal(missing.calls.length,0);
  const pendingSetup = fixture({ phoneLookupError: "PGRST202" });
  const created = await pendingSetup.actions.register(input);
  assert.equal(created.ok,true); assert.match(created.message,/email and password/);
  assert.match(created.message,/add your number under Account/);
  assert.equal(pendingSetup.calls[0][0],"signup");
});
test("phone normalization accepts international country codes and rejects malformed or oversized input", () => {
  assert.equal(phoneValidation.normalizePhone("+1 (202) 555-0123"), "+12025550123");
  for (const value of [null, {}, "abc", "12345", "++919876543210", "+0123456789", "+"+"1".repeat(16), "9".repeat(41)]) assert.equal(phoneValidation.normalizePhone(value),null);
});
