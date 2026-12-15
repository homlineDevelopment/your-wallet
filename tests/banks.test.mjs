import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(file, mocks = {}) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(js, { exports, require: name => {
    if (name in mocks) return mocks[name];
    throw Error(`Unexpected dependency: ${name}`);
  } });
  return exports;
}
const validation = load("src/lib/banks/validation.ts");
const id = "d2f60796-065d-49f6-b570-de463d0b1bde";
const input = { requestId: id, name: "Personal", age: "" };
function fixture({ verified = true, anonymous = false, duplicate = false, previous = null, ageFailure = false, insertFailure = false, suspended = false, authError = false, signedIn = true } = {}) {
  const calls = [];
  const user = { id: "signed-in-owner", email_confirmed_at: verified ? "date" : null, is_anonymous: anonymous };
  const supabase = {
    auth: { getClaims: async () => ({ data: signedIn ? { claims: { sub: user.id, role: "authenticated", is_anonymous: anonymous } } : null, error: authError ? {} : null }) },
    from(table) {
      calls.push(["from", table]);
      let operation;
      const query = {
        insert(row) { operation = "insert"; calls.push(["insert", row]); return query; },
        update(row) { operation = "update"; calls.push(["update", row]); return query; },
        select(columns) { calls.push(["select", columns]); return query; },
        eq(column, value) { calls.push(["eq", column, value]); return query; },
        async single() {
          if (!verified || suspended || anonymous) return { data: null, error: { code: "42501" } };
          return { data: duplicate || insertFailure ? null : { id, name: "Personal" }, error: duplicate ? { code: "23505" } : insertFailure ? { code: "42501", message: "private database details" } : null };
        },
        async maybeSingle() {
          return operation === "update" ? { data: ageFailure ? null : { user_id: user.id }, error: ageFailure ? { message: "private database details" } : null } : { data: previous, error: null };
        },
      };
      return query;
    },
  };
  const actions = load("src/app/dashboard/actions.ts", {
    "next/cache": { revalidatePath: path => calls.push(["refresh", path]) },
    "@/lib/supabase/server": { createClient: async () => { calls.push(["client"]); return supabase; } },
    "@/lib/banks/validation": validation,
  });
  return { actions, calls };
}

test("bank validation rejects malformed names, ages and submission identifiers", () => {
  for (const name of ["", " ", "x".repeat(81), "a\nb", null]) assert.equal(validation.validateBankInput({ ...input, name }).ok, false);
  for (const age of ["-1", "121", "1.5", "1e2", "NaN", 25, null]) assert.equal(validation.validateBankInput({ ...input, age }).ok, false);
  for (const requestId of ["not-a-uuid", null, {}]) assert.equal(validation.validateBankInput({ ...input, requestId }).ok, false);
  for (const age of ["0", "120", "25", ""]) assert.equal(validation.validateBankInput({ ...input, age }).ok, true);
  assert.equal(validation.validateBankInput({ ...input, name: "  Personal  " }).name, "Personal");
});

test("invalid input is rejected before contacting Supabase", async () => {
  const { actions, calls } = fixture();
  assert.equal((await actions.createBank({ ...input, age: "121" })).ok, false);
  assert.equal(calls.length, 0);
});

test("signed-out, invalid-token and anonymous users cannot reach wallet writes", async () => {
  for (const options of [{ signedIn: false }, { authError: true }, { anonymous: true }]) {
    const { actions, calls } = fixture(options);
    assert.equal((await actions.createBank(input)).ok, false);
    assert.equal(calls.some(call => call[0] === "from"), false);
  }
});

test("live RLS denies unverified and suspended owners even with valid signed claims", async () => {
  for (const options of [{ verified: false }, { suspended: true }]) {
    const { actions, calls } = fixture(options);
    assert.equal((await actions.createBank({ ...input, age: "25" })).ok, false);
    assert.equal(calls.some(call => call[0] === "refresh" || call[0] === "update"), false);
  }
});

test("ownership comes from the verified session; optional blank age never overwrites a profile", async () => {
  const { actions, calls } = fixture();
  const result = await actions.createBank({ ...input, user_id: "another-user", age_reference_date: "1990-01-01" });
  assert.equal(result.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(calls.find(call => call[0] === "insert")[1])), { id, name: "Personal", user_id: "signed-in-owner" });
  assert.equal(calls.some(call => call[1] === "profiles"), false);
  assert.ok(calls.some(call => call[0] === "refresh" && call[1] === "/dashboard"));
});

test("owner age updates only the current profile and leaves reference-date stamping to the database", async () => {
  const { actions, calls } = fixture();
  assert.equal((await actions.createBank({ ...input, age: "25" })).ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(calls.find(call => call[0] === "update")[1])), { age_at_reference: 25 });
  assert.ok(calls.some(call => call[0] === "eq" && call[1] === "user_id" && call[2] === "signed-in-owner"));
});

test("a retry with the same submission ID recovers the saved bank with owner scoping", async () => {
  const { actions, calls } = fixture({ duplicate: true, previous: { id, name: "Personal" } });
  assert.equal((await actions.createBank(input)).ok, true);
  assert.ok(calls.some(call => call[0] === "eq" && call[1] === "id" && call[2] === id));
  assert.ok(calls.some(call => call[0] === "eq" && call[1] === "user_id" && call[2] === "signed-in-owner"));
  assert.equal(calls.filter(call => call[0] === "insert").length, 1);
});

test("unrelated duplicate names cannot overwrite or claim an existing bank", async () => {
  for (const previous of [null, { id, name: "Different name" }]) {
    const { actions, calls } = fixture({ duplicate: true, previous });
    const result = await actions.createBank({ ...input, age: "25" });
    assert.equal(result.ok, false);
    assert.equal(result.field, "name");
    assert.equal(calls.some(call => call[0] === "update"), false);
  }
});

test("failed optional age update reports a saved bank and an explicit warning", async () => {
  const { actions } = fixture({ ageFailure: true });
  const result = await actions.createBank({ ...input, age: "25" });
  assert.equal(result.ok, true);
  assert.match(result.warning, /wallet was created.*age could not be saved/);
});

test("database errors are sanitized and do not trigger a profile update", async () => {
  const { actions, calls } = fixture({ insertFailure: true });
  const result = await actions.createBank({ ...input, age: "25" });
  assert.equal(result.ok, false);
  assert.equal(result.message.includes("private database details"), false);
  assert.equal(calls.some(call => call[0] === "update"), false);
});

test("age display is explicitly approximate and advances at the reference anniversary", () => {
  assert.equal(validation.estimatedOwnerAge(null, null, "2026-12-08"), null);
  assert.equal(validation.estimatedOwnerAge(25, "2025-12-08", "2026-12-07"), 25);
  assert.equal(validation.estimatedOwnerAge(25, "2025-12-08", "2026-12-08"), 26);
  assert.equal(validation.estimatedOwnerAge(25, "2025-12-08", "2027-01-01"), 26);
});
