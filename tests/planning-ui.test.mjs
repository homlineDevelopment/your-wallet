import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const occurrenceId = "aaaaaaaa-0000-4000-8000-000000000001";
const requestId = "bbbbbbbb-0000-4000-8000-000000000002";
const bankId = "cccccccc-0000-4000-8000-000000000003";
const expenseId = "dddddddd-0000-4000-8000-000000000004";
const payment = { id: requestId, bank_id: bankId, name: "Rent", amount: "123.45", description: "", frequency: "MONTHLY", reminder_days: 3, next_date: "2026-12-15" };
function fixture(overrides = {}, modalOverride, dataOverride = {}) {
  let stateIndex = 0;
  const calls = [], tasks = [], errors = [], exports = {};
  const jsx = (type, props) => ({ type, props });
  const dependencies = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    react: {
      useRef: initial => ({ current: initial }),
      useState: initial => { const index = stateIndex++; return [index in overrides ? overrides[index] : typeof initial === "function" ? initial() : initial, value => { if (index === 13) errors.push(value); }]; },
      useTransition: () => [false, callback => { tasks.push(callback()); }],
    },
    "@/components/finance/FinanceDialog": { default: "dialog" },
    "@/components/ui/TextField": { default: "field" },
    "@/components/ui/SubmitButton": { default: "submit" },
    "@/lib/request-id": { createRequestId: () => requestId },
    "@/lib/finance/money": { indianToday: () => "2026-12-15", formatDate: value => value, formatMoney: value => value },
    "@/app/dashboard/planning-actions": { mutatePlanning: async input => { calls.push(input); return { ok: true, message: "Saved" }; }, findMatchingExpenses: async () => ({ expenses: [] }) },
    "@/lib/planning/validation": { validatePlanning: input => input.confirmed === true ? null : "Confirm the actual payment first" },
  };
  const js = ts.transpileModule(fs.readFileSync("src/components/planning/PlanningDialog.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(js, { exports, require: name => { if (!(name in dependencies)) throw Error(name); return dependencies[name]; } });
  const tree = exports.default({ modal: modalOverride ?? { mode: "pay", occurrence: { id: occurrenceId, bank_id: bankId, amount: "123.45" }, payment }, data: { balances: [{ bank_id: bankId }], occurrences: [], allocations: [], ...dataOverride }, onClose() {}, onSaved() {} });
  function find(node, type) {
    if (!node || typeof node !== "object") return null;
    if (node.type === type) return node;
    for (const child of [node.props?.children].flat(Infinity)) { const match = find(child, type); if (match) return match; }
    return null;
  }
  return { calls, tasks, errors, tree, submit: () => find(tree,"form").props.onSubmit({ preventDefault() {} }) };
}
test("Mark as Paid requires explicit confirmation before recording an expense", async () => {
  const f = fixture(); await f.submit(); await Promise.all(f.tasks);
  assert.equal(f.calls.length,0); assert.match(f.errors.at(-1),/Confirm/);
});
test("rapid repeated payment submission uses one stable request and one action", async () => {
  const f = fixture({ 9: true });
  const first = f.submit(), second = f.submit();
  await Promise.all([first, second, ...f.tasks]);
  assert.equal(f.calls.length,1); assert.equal(f.calls[0].requestId,requestId);
  assert.equal(f.calls[0].amount,"123.45"); assert.equal(f.calls[0].date,"2026-12-15");
  assert.equal(f.calls[0].existingExpense,undefined);
});
test("link mode never falls back to creating a new expense without a selected match", async () => {
  const invalid = fixture({ 9: true, 10: true }); await invalid.submit();
  assert.equal(invalid.calls.length,0); assert.match(invalid.errors.at(-1),/matching expense/);
  const linked = fixture({ 9: true, 10: true, 11: expenseId }); await linked.submit(); await Promise.all(linked.tasks);
  assert.equal(linked.calls.length,1); assert.equal(linked.calls[0].existingExpense,expenseId);
});


test("using savings requires purchase confirmation and sends one stable purchase request", async () => {
  const goal={id:occurrenceId,bank_id:bankId,name:"Laptop",saved_amount:"80.00",target_amount:"100.00",target_date:"2027-01-01",status:"ACTIVE"};
  const data={savingsFeatures:true,balances:[{bank_id:bankId,name:"Personal",available:"20.00",reserved:"80.00"}]};
  const rejected=fixture({}, {mode:"goal-use",goal}, data);await rejected.submit();await Promise.all(rejected.tasks);assert.equal(rejected.calls.length,0);
  const f=fixture({9:true}, {mode:"goal-use",goal}, data);const first=f.submit(),second=f.submit();await Promise.all([first,second,...f.tasks]);
  assert.equal(f.calls.length,1);assert.equal(f.calls[0].kind,"goal-use");assert.equal(f.calls[0].amount,"80.00");assert.equal(f.calls[0].activity,"Laptop");assert.equal(f.calls[0].confirmed,true);assert.equal(f.calls[0].requestId,requestId);
  assert.match(JSON.stringify(f.tree),/Reserved for this goal:/);
});

test("add savings displays available wallet funds without requesting matching expenses", () => {
  const goal={id:occurrenceId,bank_id:bankId,name:"Laptop",saved_amount:"80.00"};
  const f=fixture({}, {mode:"allocation",goal,withdraw:false},{balances:[{bank_id:bankId,name:"Personal",available:"20.00"}]});
  assert.match(JSON.stringify(f.tree),/Available in Personal: 20.00/);assert.equal(f.calls.length,0);
});
