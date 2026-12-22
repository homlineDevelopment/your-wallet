import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(path, dependencies = {}) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(js, { exports, require: name => { if (!(name in dependencies)) throw Error(name); return dependencies[name]; } });
  return exports;
}
const money = load("src/lib/finance/money.ts");
const financeValidation = load("src/lib/finance/validation.ts", { "./money": money });
const validation = load("src/lib/planning/validation.ts", { "@/lib/finance/money": money, "@/lib/finance/validation": financeValidation });
const calculations = load("src/lib/planning/calculations.ts", { "@/lib/finance/money": money });
const id = "aaaaaaaa-0000-4000-8000-000000000001";
const bank = "bbbbbbbb-0000-4000-8000-000000000002";
const requestId = "cccccccc-0000-4000-8000-000000000003";
const input = { kind: "goal-save", id, bankId: bank, name: "Goal", description: "", amount: "100.01", date: "2027-01-31", initial: "0" };

test("savings calculations retain paise, round monthly suggestions up and identify overdue goals", () => {
  const p = calculations.goalProgress({ target_amount: "100.01", saved_amount: "0", target_date: "2027-02-28", status: "ACTIVE" }, "2026-12-15");
  assert.equal(p.monthly, "33.34"); assert.equal(p.remaining, "100.01"); assert.equal(p.percent, 0);
  const overdue = calculations.goalProgress({ target_amount: "100", saved_amount: "30", target_date: "2026-01-31", status: "ACTIVE" }, "2026-12-15");
  assert.equal(overdue.overdue, true); assert.equal(overdue.monthly, "70.00"); assert.equal(overdue.percent, 30);
  const completed = calculations.goalProgress({ target_amount: "100", saved_amount: "120", target_date: "2026-01-31", status: "COMPLETED" }, "2026-12-15");
  assert.equal(completed.remaining, "0.00"); assert.equal(completed.overdue, false);
});
test("payment totals distinguish upcoming, due, overdue and paid without Number rounding", () => {
  const values = [{ status: "PENDING", due_date: "2026-12-14", amount: "9999999999999999.99" }, { status: "PENDING", due_date: "2026-12-14", amount: "0.01" }, { status: "PENDING", due_date: "2026-12-15", amount: "20.10" }, { status: "PENDING", due_date: "2026-12-16", amount: "30" }, { status: "PAID", due_date: "2026-12-14", amount: "999" }];
  const sums = calculations.paymentTotals(values, "2026-12-15");
  assert.equal(sums.overdue, "10000000000000000.00"); assert.equal(sums.due, "20.10"); assert.equal(sums.upcoming, "30.00");
});
test("planning validates exact amounts, finite calendar dates, confirmations and immutable edit setup", () => {
  assert.equal(validation.validatePlanning(input), null);
  for (const amount of ["0", "-1", "1.001", "1e2", "NaN", "Infinity", "1,000", "10000000000000000"])
    assert.notEqual(validation.validatePlanning({ ...input, amount }), null);
  for (const date of ["2025-02-29", "infinity", "2026-13-01", "0001-01-01"])
    assert.notEqual(validation.validatePlanning({ ...input, date }), null);
  assert.notEqual(validation.validatePlanning({ ...input, version: "2026-12-15T10:00:00Z", initial: "1" }), null);
  assert.notEqual(validation.validatePlanning({ kind: "goal-cancel", id, version: "2026-12-15T10:00:00Z", confirmed: false }), null);
  assert.notEqual(validation.validatePlanning({ kind: "payment-pay", id, requestId, amount: "50", date: "9999-01-01", confirmed: true }), null);
  for (const reminder of [0,1,3,7]) assert.equal(validation.validatePlanning({ ...input, kind: "payment-save", frequency: "MONTHLY", reminder }), null);
  assert.notEqual(validation.validatePlanning({ ...input, kind: "payment-save", frequency: "DAILY", reminder: 2 }), null);
});

function fixture({ role = "USER", denied = false, error = null } = {}) {
  const calls = [];
  const supabase = { rpc: async (name,args) => { calls.push(["rpc",name,args]); return { error: role !== "USER" ? { code: "42501" } : error, data: null }; } };
  const actions = load("src/app/dashboard/planning-actions.ts", {
    "next/cache": { revalidatePath: (...args) => calls.push(["refresh",...args]) },
    "next/navigation": { redirect: redirect => { throw { redirect }; } },
    "@/lib/auth/roles": { requireSession: async () => { calls.push(["session"]); if (denied) throw { redirect: "/login" }; return { supabase, user: { id: "verified-owner" } }; }, requireActiveAccount: async () => { calls.push(["guard"]); if (denied) throw { redirect: "/account-unavailable" }; return { role, supabase, user: { id: "verified-owner" } }; } },
    "@/lib/planning/data": { loadOverview: async () => ({ status: "ready", data: {} }), planningFailure: () => ({ status: "error", message: "Unavailable" }) },
    "@/lib/planning/validation": validation, "@/lib/finance/validation": financeValidation,
  });
  return { actions, calls };
}
test("planning actions reject invalid sessions before RPC and respect transactional database authorization failures", async () => {
  const signedOut = fixture({ denied: true });
  await assert.rejects(signedOut.actions.mutatePlanning(input), e => e.redirect === "/login");
  assert.equal(signedOut.calls.some(c => c[0] === "rpc"), false);
  for (const options of [{ role: "ADMIN" }, { error: { code: "42501" } }]) {
    const f = fixture(options);
    assert.equal((await f.actions.mutatePlanning(input)).ok, false);
    assert.equal(f.calls.filter(c => c[0] === "rpc").length, 1);
    assert.equal(f.calls.some(c => c[0] === "guard" || c[0] === "refresh"), false);
  }
});
test("server actions allowlist RPC inputs and never forward browser ownership or roles", async () => {
  const f = fixture();
  assert.equal((await f.actions.mutatePlanning({ ...input, user_id: "other", role: "ADMIN", saved_amount: "999" })).ok, true);
  const args = f.calls.find(c => c[0] === "rpc")[2];
  assert.equal(args.p_id,id);assert.equal(args.p_bank_id,bank);assert.equal(args.p_target,"100.01");
  assert.equal("user_id" in args,false);assert.equal("saved_amount" in args,false);
  assert.ok(f.calls.some(c => c[0] === "refresh" && c[1] === "/dashboard"));
});
test("invalid and unconfirmed action inputs never reach the database and failures do not revalidate", async () => {
  const invalid = fixture(); await invalid.actions.mutatePlanning({ ...input, amount: "1e3" }); assert.equal(invalid.calls.length,0);
  const rejected = fixture({ error: { code: "23514", message: "Insufficient available balance" } });
  const r = await rejected.actions.mutatePlanning({ kind: "goal-allocation", id, requestId, amount: "20", withdraw: false });
  assert.equal(r.ok,false); assert.match(r.message,/Insufficient/);assert.equal(rejected.calls.some(c=>c[0]==='refresh'),false);
});
test("missing schema yields a setup state instead of fake financial zeroes", async () => {
  const data = load("src/lib/planning/data.ts", { "server-only": {}, "@/lib/finance/money": money });
  const result = await data.loadPlanning({ rpc: async () => ({ error: { code: "PGRST202" } }) });
  assert.equal(result.status,"setup"); assert.equal("data" in result,false);
  assert.equal((await data.loadOverview({ rpc: async () => ({ data: { unread: 0, balances: [{ bank_id: bank, name: "Private", total: 1.1 }], notifications: [] } }) })).status,"error");
});


test("savings purchases validate confirmation, precision, activity and past/current dates", () => {
  const purchase={kind:"goal-use",id,requestId,amount:"20.10",date:"2026-12-15",activity:"Laptop",confirmed:true};
  assert.equal(validation.validatePlanning(purchase),null);
  for(const bad of [{confirmed:false},{amount:"0"},{amount:"1.001"},{date:"9999-01-01"},{activity:""},{activity:"x".repeat(201)},{activity:"bad\nname"}])assert.notEqual(validation.validatePlanning({...purchase,...bad}),null);
  for(const reminder of [null,0,1,3,7])assert.equal(validation.validatePlanning({...input,reminder}),null);
  assert.notEqual(validation.validatePlanning({...input,reminder:2}),null);
});

test("new savings RPC arguments are owner-free and preserve legacy goal saves", async()=>{
  const f=fixture();await f.actions.mutatePlanning({...input,reminder:3});
  assert.equal(f.calls.find(c=>c[0]==="rpc")[1],"save_savings_goal_v2");assert.equal(f.calls.find(c=>c[0]==="rpc")[2].p_reminder,3);
  const purchase=fixture();await purchase.actions.mutatePlanning({kind:"goal-use",id,requestId,amount:"10",date:"2026-12-15",activity:" Laptop ",confirmed:true,user_id:"other"});
  const rpc=purchase.calls.find(c=>c[0]==="rpc");assert.equal(rpc[1],"use_savings");assert.equal(rpc[2].p_activity,"Laptop");assert.equal("user_id" in rpc[2],false);
});

test("planning parser accepts new notices/purchases and supports unapplied migrations",()=>{
  const parser=load("src/lib/planning/data.ts",{"server-only":{},"@/lib/finance/money":money});
  const base={unread:0,notifications:[],balances:[],goals:[],allocations:[],payments:[],occurrences:[]};
  assert.equal(parser.parsePlanning(base).savingsFeatures,undefined);
  const data=parser.parsePlanning({...base,savings_enhancements:true,goals:[{id,bank_id:bank,name:"Laptop",description:"",target_amount:"100",saved_amount:"0",target_date:"2027-01-01",status:"USED",reminder_days:3,updated_at:"now"}],allocations:[{id,goal_id:id,amount:"-100",kind:"PURCHASE",created_at:"now"}]});
  assert.equal(data.savingsFeatures,true);assert.equal(data.goals[0].status,"USED");assert.equal(data.goals[0].reminder_days,3);assert.equal(data.allocations[0].kind,"PURCHASE");
});
