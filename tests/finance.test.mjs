import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(file, mocks = {}) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(js, { exports, require: name => { if (name in mocks) return mocks[name]; throw Error(`Unexpected dependency: ${name}`); } });
  return exports;
}
const money = load("src/lib/finance/money.ts");
const validation = load("src/lib/finance/validation.ts", { "./money": money });
const reporting = load("src/lib/finance/report.ts", { "./money": money });
const dataModule = load("src/lib/finance/data.ts", { "server-only": {}, "./money": money, "./report": reporting });
const owner = "aaaaaaaa-0000-4000-8000-000000000001";
const bankId = "bbbbbbbb-0000-4000-8000-000000000001";
const otherBank = "bbbbbbbb-0000-4000-8000-000000000002";
const id = i => `00000000-0000-4000-8000-${i.toString(16).padStart(12, "0")}`;
const today = money.indianToday();
const version = "2026-12-01T10:00:00.000Z";
const reference = { age: 25, date: "2026-12-08" };
const input = { bankId, transactionId: id(1), activity: "Salary", amount: "100.00", date: today, type: "Income" };
function transaction(i, overrides = {}) {
  return { transaction_id: id(i), bank_id: bankId, user_id: owner, activity: "Record", amount: "1.00", transaction_type: "Income", transaction_date: "2026-12-01", created_at: version, updated_at: version, deleted_at: null, payment_method: "Other", notes: "Preserve notes", folder_id: null, category_id: null, ...overrides };
}
function fixture({ records = [], verified = true, anonymous = false, archived = false, rowCap = 500, failBatch = 0, suspended = false, authError = false, omitCount = false } = {}) {
  const calls = [], refreshes = [], rows = structuredClone(records);
  const user = { id: owner, email_confirmed_at: verified ? version : null, is_anonymous: anonymous };
  let updateCount = 0, batch = 0;
  const banks = [{ id: bankId, user_id: owner, archived_at: archived ? version : null }, { id: otherBank, user_id: "another-owner", archived_at: null }];
  const supabase = { auth: { getClaims: async () => ({ data: { claims: { sub: user.id, role: "authenticated", is_anonymous: anonymous } }, error: authError ? {} : null }) }, from(table) {
    const filters = [], ordering = [];
    let mode = "read", values, limit = rowCap, exactCount = false;
    const call = { table, filters, ordering, mode, columns: "" }; calls.push(call);
    const query = {
      select(columns, options) { call.columns = columns; exactCount = options?.count === "exact"; call.exactCount = exactCount; return query; },
      eq(column, value) { filters.push(["eq", column, value]); return query; },
      is(column, value) { filters.push(["eq", column, value]); return query; },
      gt(column, value) { filters.push(["gt", column, value]); return query; },
      order(column, options = {}) { ordering.push([column, options.ascending !== false]); return query; },
      limit(value) { limit = Math.min(rowCap, value); return query; },
      insert(value) { mode = call.mode = "insert"; values = call.values = value; return query; },
      update(value) { mode = call.mode = "update"; values = call.values = value; return query; },
      async returns() { batch++; if (batch === failBatch) return { data: null, error: { message: "private" } }; return execute(); },
      async single() { const result = execute(); return { ...result, data: result.data?.[0] ?? null }; },
      async maybeSingle() { const result = execute(); return { ...result, data: result.data?.[0] ?? null }; },
    };
    function execute() {
      // Mirror the live RLS predicate; a valid JWT alone does not grant access.
      if (!verified || anonymous || suspended) return { data: [], error: null };
      const tableRows = table === "banks" ? banks : rows;
      if (mode === "insert") {
        if (rows.some(row => row.transaction_id === values.transaction_id)) return { data: null, error: { code: "23505" } };
        const row = transaction(999, { ...values, created_at: version, updated_at: version }); rows.push(row);
        return { data: [row], error: null };
      }
      let found = tableRows.filter(row => row.user_id === owner && filters.every(([operation, column, value]) => operation === "eq" ? row[column] === value : row[column] > value));
      if (mode === "update") { found.forEach(row => Object.assign(row, values, { updated_at: `2026-12-08T10:00:${String(++updateCount).padStart(2, "0")}.000Z` })); }
      for (const [column, ascending] of ordering.toReversed()) found = found.toSorted((a, b) => String(a[column]).localeCompare(String(b[column])) * (ascending ? 1 : -1));
      return { data: structuredClone(found.slice(0, limit)), error: null, count: exactCount && !omitCount ? found.length : null };
    }
    return query;
  } };
  const actions = load("src/app/dashboard/transaction-actions.ts", {
    "next/cache": { revalidatePath: path => refreshes.push(path) },
    "@/lib/supabase/server": { createClient: async () => supabase },
    "@/lib/finance/money": money, "@/lib/finance/validation": validation,
  });
  return { actions, supabase, rows, calls, refreshes };
}

test("raw amount precision, positivity, finite values and database bounds are validated before rounding", () => {
  for (const amount of ["0", "-1", "0.001", "1.999", "1e3", "NaN", "Infinity", "1,000", "10000000000000000", 10, null]) assert.equal(validation.validateTransaction({ ...input, amount }, today).ok, false, String(amount));
  for (const amount of ["0.01", "1", "1.2", "9999999999999999.99"]) assert.equal(validation.validateTransaction({ ...input, amount }, today).ok, true);
  assert.equal(validation.validateTransaction({ ...input, amount: "1.2" }, today).value.amount, "1.20");
});
test("calendar validation rejects impossible and future dates and derives today in India", () => {
  for (const date of ["2025-02-29", "2026-02-30", "2026-13-01", "0000-01-01", "9999-01-01", "2026-1-01"]) assert.equal(validation.validDate(date, "2026-12-08"), false, date);
  assert.equal(validation.validDate("2024-02-29", "2026-12-08"), true);
  assert.equal(money.indianToday(new Date("2026-12-07T18:29:59Z")), "2026-12-07");
  assert.equal(money.indianToday(new Date("2026-12-07T18:30:00Z")), "2026-12-08");
});
test("financial sums retain every paise even beyond JavaScript's safe integer range", () => {
  const report = reporting.buildReport([transaction(1, { amount: "9999999999999999.99" }), transaction(2, { amount: "0.01" }), transaction(3, { amount: "0.10", transaction_type: "Expense" })], "2026-12-08", reference);
  assert.equal(report.totalIncome, "10000000000000000.00");
  assert.equal(report.balance, "9999999999999999.90");
  assert.equal(money.fromPaise(money.toPaise("0.10") + money.toPaise("0.20")), "0.30");
  assert.equal(money.formatMoney("9999999999999999.99"), "₹9,99,99,99,99,99,99,999.99");
});
test("candles carry prior balances, include opening in extrema and preserve idle months", () => {
  const report = reporting.buildReport([
    transaction(1, { amount: "100.00", transaction_date: "2026-06-30" }),
    transaction(2, { amount: "150.00", transaction_type: "Expense", transaction_date: "2026-07-01" }),
    transaction(3, { amount: "80.00", transaction_date: "2026-07-02" }),
  ], "2026-12-08", reference);
  const july = report.months.find(row => row.month === "2026-07");
  assert.deepEqual([july.open, july.high, july.low, july.close, july.net], ["100.00", "100.00", "-50.00", "30.00", "-70.00"]);
  const august = report.months.find(row => row.month === "2026-08");
  assert.deepEqual([august.open, august.close, august.high, august.low, august.count], ["30.00", "30.00", "30.00", "30.00", 0]);
  const six = reporting.chartMonths(report.months, "6M", "2026-12-08");
  assert.equal(six.length, 6); assert.equal(six[0].open, "100.00");
  assert.equal(report.monthlyIncome, "0.00"); assert.equal(report.monthlyExpenses, "0.00");
  assert.equal(report.months.at(-1).close, report.balance);
});
test("chart 6M, 1Y and ALL ranges handle year boundaries and short histories", () => {
  const report = reporting.buildReport([transaction(1, { transaction_date: "2026-12-01" })], "2026-12-08", reference);
  assert.equal(reporting.chartMonths(report.months, "6M", "2026-12-08").length, 6);
  const year = reporting.chartMonths(report.months, "1Y", "2026-12-08");
  assert.equal(year.length, 12); assert.equal(year[0].month, "2026-01");
  assert.equal(reporting.chartMonths(report.months, "ALL", "2026-12-08").length, 1);
  assert.equal(reporting.chartMonths([], "ALL", "2026-12-08").length, 0);
});
test("same-day records have deterministic financial ordering and negative balances are supported", () => {
  const rows = [transaction(2, { amount: "100.00" }), transaction(1, { amount: "100.00", transaction_type: "Expense" })];
  const a = reporting.buildReport(rows, "2026-12-08", reference), b = reporting.buildReport(rows.toReversed(), "2026-12-08", reference);
  assert.equal(a.months[0].low, "-100.00"); assert.equal(a.months[0].high, "0.00");
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});
test("estimated age earnings use transaction dates, exclude expenses and reconcile all recorded income", () => {
  const report = reporting.buildReport([
    transaction(1, { amount: "100.00", transaction_date: "2025-12-07" }),
    transaction(2, { amount: "200.00", transaction_date: "2025-12-08" }),
    transaction(3, { amount: "300.00", transaction_date: "2026-12-08" }),
    transaction(4, { amount: "50.00", transaction_date: "1999-01-01" }),
    transaction(5, { amount: "900.00", transaction_type: "Expense" }),
  ], "2026-12-08", reference);
  assert.equal(report.age.current, 25); assert.equal(report.age.currentIncome, "300.00");
  assert.equal(report.age.groups.find(group => group.age === 23).income, "100.00");
  assert.equal(report.age.groups.find(group => group.age === 24).income, "200.00");
  assert.equal(report.age.groups.find(group => group.age === null).income, "50.00");
  assert.equal(money.fromPaise(report.age.groups.reduce((sum, group) => sum + money.toPaise(group.income), BigInt(0))), report.totalIncome);
  assert.equal(reporting.buildReport([], "2026-12-08", { age: null, date: null }).age, null);
  assert.equal(reporting.estimatedBirthDate({ age: 23, date: "2024-02-29" }), "2001-02-28");
});
test("income and expense creation, editing and soft deletion recalculate actual stored records", async () => {
  const f = fixture();
  assert.equal((await f.actions.saveTransaction(input)).ok, true);
  assert.equal((await f.actions.saveTransaction({ ...input, transactionId: id(2), type: "Expense", amount: "20.10" })).ok, true);
  let snapshot = await dataModule.loadBankSnapshot(f.supabase, owner, bankId, 1, today, reference);
  assert.equal(snapshot.report.balance, "79.90"); assert.equal(snapshot.report.monthlyExpenses, "20.10");
  const expense = f.rows.find(row => row.transaction_id === id(2));
  assert.equal((await f.actions.saveTransaction({ ...input, transactionId: id(2), type: "Expense", amount: "25.20", updatedAt: expense.updated_at })).ok, true);
  assert.equal(expense.notes, "Preserve notes");
  snapshot = await dataModule.loadBankSnapshot(f.supabase, owner, bankId, 1, today, reference);
  assert.equal(snapshot.report.balance, "74.80");
  assert.equal((await f.actions.deleteTransaction({ bankId, transactionId: id(2), updatedAt: expense.updated_at })).ok, true);
  snapshot = await dataModule.loadBankSnapshot(f.supabase, owner, bankId, 1, today, reference);
  assert.equal(snapshot.count, 1); assert.equal(snapshot.report.balance, "100.00");
  assert.equal(f.rows.length, 2); assert.ok(expense.deleted_at); assert.equal(f.refreshes.length, 4);
});
test("ownership is session-derived, private bank IDs are checked and privileged input is discarded", async () => {
  const f = fixture();
  assert.equal((await f.actions.saveTransaction({ ...input, user_id: "another-owner", folder_id: "injected", deleted_at: version })).ok, true);
  const inserted = f.calls.find(call => call.mode === "insert").values;
  assert.equal(inserted.user_id, owner); assert.equal(inserted.bank_id, bankId);
  assert.equal("folder_id" in inserted, false); assert.equal("category_id" in inserted, false); assert.equal("deleted_at" in inserted, false);
  for (const action of [() => f.actions.saveTransaction({ ...input, bankId: otherBank }), () => f.actions.deleteTransaction({ bankId: otherBank, transactionId: id(1), updatedAt: version })]) assert.equal((await action()).ok, false);
  for (const call of f.calls.filter(call => call.mode === "update")) assert.fail(`Unexpected write: ${JSON.stringify(call)}`);
});
test("unverified, anonymous, suspended, invalid-token and archived-bank writes fail before touching transactions", async () => {
  for (const options of [{ verified: false }, { anonymous: true }, { archived: true }, { suspended: true }, { authError: true }]) {
    const f = fixture(options);
    assert.equal((await f.actions.saveTransaction(input)).ok, false);
    assert.equal((await f.actions.deleteTransaction({ bankId, transactionId: id(1), updatedAt: version })).ok, false);
    assert.equal(f.calls.some(call => call.table === "transactions"), false);
  }
});
test("submission retries do not duplicate money and reused IDs cannot replace different records", async () => {
  const f = fixture();
  assert.equal((await f.actions.saveTransaction(input)).ok, true);
  assert.equal((await f.actions.saveTransaction(input)).ok, true);
  assert.equal((await f.actions.saveTransaction({ ...input, amount: "500" })).ok, false);
  assert.equal(f.rows.length, 1); assert.equal(f.rows[0].amount, "100.00");
});
test("stale edits/deletions cannot overwrite changes; lost successful responses are recoverable", async () => {
  const f = fixture({ records: [transaction(1)] });
  const edit = { ...input, amount: "5", updatedAt: version };
  assert.equal((await f.actions.saveTransaction(edit)).ok, true);
  assert.equal((await f.actions.saveTransaction(edit)).ok, true);
  assert.equal((await f.actions.saveTransaction({ ...edit, amount: "6" })).ok, false);
  assert.equal((await f.actions.deleteTransaction({ bankId, transactionId: id(1), updatedAt: version })).ok, false);
  const deletion = { bankId, transactionId: id(1), updatedAt: f.rows[0].updated_at };
  assert.equal((await f.actions.deleteTransaction(deletion)).ok, true);
  assert.equal((await f.actions.deleteTransaction(deletion)).ok, true);
});
test("pagination and summaries exhaust API row caps and exclude other banks/users/deleted records", async () => {
  const records = Array.from({ length: 1007 }, (_, i) => transaction(i + 1));
  records.push(transaction(2000, { deleted_at: version }), transaction(2001, { bank_id: otherBank }), transaction(2002, { user_id: "another-owner" }));
  const f = fixture({ records, rowCap: 127 });
  const snapshot = await dataModule.loadBankSnapshot(f.supabase, owner, bankId, 999, "2026-12-08", reference);
  assert.equal(snapshot.count, 1007); assert.equal(snapshot.report.totalIncome, "1007.00");
  assert.equal(snapshot.page, 101); assert.equal(snapshot.transactions.length, 7);
  const first = await dataModule.loadBankSnapshot(f.supabase, owner, bankId, 1, "2026-12-08", reference);
  assert.equal(first.transactions.length, 10); assert.equal(first.transactions[0].transaction_id, id(1007));
  for (const call of f.calls) {
    assert.ok(call.columns.includes("amount::text"));
    assert.ok(call.filters.some(filter => filter[1] === "bank_id" && filter[2] === bankId));
    assert.ok(call.filters.some(filter => filter[1] === "user_id" && filter[2] === owner));
    assert.ok(call.filters.some(filter => filter[1] === "deleted_at" && filter[2] === null));
  }
});
test("failed history batches never return partial financial totals", async () => {
  const f = fixture({ records: Array.from({ length: 12 }, (_, i) => transaction(i + 1)), rowCap: 5, failBatch: 2 });
  await assert.rejects(dataModule.loadBankSnapshot(f.supabase, owner, bankId, 1, today, reference), /Unable to load all/);
});

test("complete first-batch history avoids an empty probe including an exact row-cap match", async () => {
  for (const length of [0, 4, 127]) {
    const f = fixture({ records: Array.from({ length }, (_, i) => transaction(i + 1)), rowCap: 127 });
    const snapshot = await dataModule.loadBankSnapshot(f.supabase, owner, bankId, 1, today, reference);
    assert.equal(snapshot.count, length);
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].exactCount, true);
  }
});

test("missing count metadata still exhausts history and counts are requested only once", async () => {
  for (const omitCount of [true, false]) {
    const f = fixture({ records: Array.from({ length: 8 }, (_, i) => transaction(i + 1)), rowCap: 3, omitCount });
    const snapshot = await dataModule.loadBankSnapshot(f.supabase, owner, bankId, 1, today, reference);
    assert.equal(snapshot.count, 8);
    assert.equal(snapshot.report.totalIncome, "8.00");
    assert.equal(f.calls.length, 4);
    assert.equal(f.calls.filter(call => call.exactCount).length, 1);
  }
});

test("only small validated wallet snapshots include records for local pagination", async () => {
  for (const length of [100,101]) {
    const f = fixture({ records: Array.from({ length }, (_, i) => transaction(i + 1)) });
    const snapshot = await dataModule.loadBankSnapshot(f.supabase, owner, bankId, 1, today, reference);
    assert.equal(snapshot.transactions.length,10);
    assert.equal(snapshot.cachedTransactions?.length,length === 100 ? 100 : undefined);
    assert.equal(snapshot.report.totalIncome, `${length}.00`);
  }
});
test("large-wallet reads use the API's 1000-row capacity without assuming smaller caps", async () => {
  const f = fixture({ records: Array.from({ length: 1000 }, (_, i) => transaction(i + 1)), rowCap: 1000 });
  const snapshot = await dataModule.loadBankSnapshot(f.supabase, owner, bankId, 1, today, reference);
  assert.equal(snapshot.count,1000); assert.equal(snapshot.report.totalIncome,"1000.00");
  assert.equal(f.calls.length,1); assert.equal(snapshot.cachedTransactions,undefined);
});

test("directory totals preserve paise, negative balances and reject incomplete snapshots", () => {
  const { walletTotals } = load("src/lib/finance/wallet-totals.ts", { "./money": money });
  const wallets = [{ id: "a" }, { id: "b" }];
  const a = { bank_id: "a", total: "9007199254740993.15", reserved: "1.03" };
  const b = { bank_id: "b", total: "-3.04", reserved: "0.00" };
  const summary = walletTotals(wallets, [b, a]);
  assert.equal(summary.total, "9007199254740990.11");
  assert.equal(summary.available, "9007199254740989.08");
  assert.equal(summary.reserved, "1.03");
  assert.equal(summary.byId.get("b"), b);
  assert.equal(walletTotals(wallets, [a]), null);
  assert.equal(walletTotals(wallets, [a, a]), null);
  assert.equal(walletTotals(wallets, [a, { ...b, bank_id: "c" }]), null);
});
