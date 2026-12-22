import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

test("planning migration: reservations, atomic payments, recurrence, privacy and lifecycle", { timeout: 120000 }, async t => {
  const db = new PGlite();
  const owner = randomUUID(), other = randomUUID(), admin = randomUUID(), unverified = randomUUID();
  const bank = randomUUID(), otherBank = randomUUID(), income = randomUUID();
  const goal = randomUUID(), reserveGoal = randomUUID(), schedule = randomUUID();
  async function as(id, role = "authenticated") {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec(`set role ${role}`);
  }
  const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
  const rpc = async (name, args = []) => one(`select public.${name}(${args.map((_, i) => `$${i + 1}`).join(',')}) as value`, args);
  const overview = async () => (await rpc("planning_overview")).value;
  const version = async (table, id) => (await one(`select updated_at::text as v from public.${table} where id=$1`, [id])).v;
  const createGoal = (id, initial = "0", target = "500") => rpc("save_savings_goal", [id, bank, "Goal", "Private description", target, "2027-12-31", initial, null]);
  const createSchedule = (id, date, frequency = "MONTHLY", amount = "100", wallet = bank) => rpc("save_recurring_payment", [id, wallet, "Payment", "Private payment", amount, frequency, date, 3, null]);
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
      create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),email_confirmed_at timestamptz,is_anonymous boolean default false,raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated,service_role;`);
    for (const [id, email, verified] of [[owner,"owner@example.invalid",true],[other,"other@example.invalid",true],[admin,"admin@example.invalid",true],[unverified,"pending@example.invalid",false]])
      await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,case when $3 then now() else null end)", [id,email,verified]);
    for (const file of fs.readdirSync("supabase/migrations").filter(f => f.endsWith(".sql")).sort()) await db.exec(fs.readFileSync(`supabase/migrations/${file}`, "utf8"));
    for (const [id,name] of [[owner,"owner"],[other,"other"],[admin,"admin"]]) await db.query("insert into public.profiles(user_id,full_name,username) values($1,$2,$2)", [id,name]);
    await db.query("select private.set_account_role($1,'ADMIN')", [admin]);
    await db.query("insert into public.banks(id,user_id,name) values($1,$2,'Personal'),($3,$4,'Other')", [bank,owner,otherBank,other]);
    await db.query("insert into public.transactions(transaction_id,user_id,bank_id,activity,amount,transaction_type) values($1,$2,$3,'Income',1000,'Income')", [income,owner,bank]);
    const today = (await one("select (statement_timestamp() at time zone 'Asia/Kolkata')::date::text as d")).d;
    const shifted = async days => (await one("select ($1::date+$2::integer)::text as d", [today,days])).d;

    await t.test("anchored month ends, quarters and leap years are correct", async () => {
      for (const [anchor,freq,index,expected] of [["2024-01-31","MONTHLY",1,"2024-02-29"],["2024-01-31","MONTHLY",2,"2024-03-31"],["2024-02-29","YEARLY",1,"2025-02-28"],["2024-02-29","YEARLY",4,"2028-02-29"],["2024-01-31","QUARTERLY",1,"2024-04-30"],["2024-02-29","WEEKLY",1,"2024-03-07"]]) {
        assert.equal((await one("select private.payment_due($1,$2,$3)::text as d", [anchor,freq,index])).d, expected);
      }
    });
    await as(owner);
    await t.test("initial allocation, idempotency, progress and reserve totals are exact", async () => {
      await createGoal(goal,"200","300"); await createGoal(goal,"200","300");
      assert.equal((await one("select count(*)::int n from public.goal_allocations")).n,1);
      assert.equal((await overview()).balances[0].available,"800");
      const request = randomUUID();
      await rpc("allocate_savings",[goal,request,"100",false]); await rpc("allocate_savings",[goal,request,"100",false]);
      assert.equal((await one("select saved_amount::text amount,status from public.savings_goals where id=$1",[goal])).amount,"300");
      assert.equal((await overview()).unread,1);
      await rpc("allocate_savings",[goal,randomUUID(),"50",true]);
      await rpc("allocate_savings",[goal,randomUUID(),"50",false]);
      assert.equal((await one("select count(*)::int n from public.notifications where goal_id=$1",[goal])).n,1);
      await assert.rejects(rpc("allocate_savings",[goal,request,"101",false]),e=>e.code==='23514');
      await assert.rejects(rpc("allocate_savings",[goal,randomUUID(),"701",false]),e=>e.code==='23514');
      await assert.rejects(rpc("allocate_savings",[goal,randomUUID(),"301",true]),e=>e.code==='23514');
      await assert.rejects(createGoal(randomUUID(),"0","0.001"),e=>e.code==='23514');
      const oldVersion=await version("savings_goals",goal);
      await rpc("save_savings_goal",[goal,bank,"Edited goal","Updated description","600","2027-12-31","0",oldVersion]);
      assert.equal((await one("select status from public.savings_goals where id=$1",[goal])).status,'ACTIVE');
      await assert.rejects(rpc("save_savings_goal",[goal,bank,"Stale edit","","700","2027-12-31","0",oldVersion]),e=>e.code==='23514');
      await rpc("save_savings_goal",[goal,bank,"Edited goal","Updated description","200","2027-12-31","0",await version("savings_goals",goal)]);
      assert.equal((await one("select status from public.savings_goals where id=$1",[goal])).status,'COMPLETED');
      await assert.rejects(rpc("save_savings_goal",[randomUUID(),otherBank,"Other wallet","","100","2027-12-31","0",null]),e=>e.code==='42501');
    });
    await t.test("expenses, edits and deletions cannot spend reserved money", async () => {
      await assert.rejects(db.query("insert into public.transactions(transaction_id,user_id,bank_id,activity,amount,transaction_type) values($1,$2,$3,'Overspend',701,'Expense')",[randomUUID(),owner,bank]),e=>e.code==='23514');
      await assert.rejects(db.query("update public.transactions set amount=100 where transaction_id=$1",[income]),e=>e.code==='23514');
      // Authenticated clients cannot hard delete in the existing schema either.
      await assert.rejects(db.query("update public.transactions set deleted_at=now() where transaction_id=$1",[income]),e=>e.code==='23514');
      assert.equal((await overview()).balances[0].total,"1000");
      await rpc("cancel_savings_goal",[goal,await version("savings_goals",goal)]);
      assert.equal((await overview()).balances[0].reserved,"0");
      assert.equal((await one("select sum(amount)::text n from public.goal_allocations where goal_id=$1",[goal])).n,"0");
      await createGoal(reserveGoal,"800","900");
      await assert.rejects(createGoal(randomUUID(),"201"),e=>e.code==='23514');
      await rpc("cancel_savings_goal",[reserveGoal,await version("savings_goals",reserveGoal)]);
    });
    await t.test("reconciliation preserves every missed date and never creates expenses", async () => {
      const before=(await one("select count(*)::int n from public.transactions")).n;
      await createSchedule(schedule,"2024-01-31");
      const data=(await rpc("planning_data")).value;
      const dates=data.occurrences.filter(p=>p.payment_id===schedule).map(p=>p.due_date);
      for(const date of ["2024-02-29","2024-03-31","2025-02-28"]) assert.ok(dates.includes(date));
      assert.ok(data.occurrences.filter(p=>p.payment_id===schedule&&p.due_date<today).every(p=>p.status==='PENDING'));
      const count=data.occurrences.length;
      assert.equal((await rpc("planning_data")).value.occurrences.length,count);
      assert.equal((await one("select count(*)::int n from public.transactions")).n,before);
      assert.equal((await one("select count(*)::int n from public.notifications")).n,(await one("select count(distinct coalesce(goal_id,occurrence_id))::int n from public.notifications")).n);
    });
    const dueSchedule=randomUUID(), upcomingSchedule=randomUUID();
    let dueOccurrence;
    await t.test("due, upcoming and overdue notifications reconcile without duplicates", async () => {
      await createSchedule(dueSchedule,today,"WEEKLY");
      await createSchedule(upcomingSchedule,await shifted(1),"WEEKLY");
      const data=(await rpc("planning_data")).value;
      dueOccurrence=data.occurrences.find(p=>p.payment_id===dueSchedule&&p.due_date===today);
      const kinds=new Set((await db.query("select kind from public.notifications")).rows.map(n=>n.kind));
      for(const kind of ['DUE','UPCOMING','OVERDUE','GOAL_COMPLETED'])assert.ok(kinds.has(kind));
      const count=(await one("select count(*)::int n from public.notifications")).n;
      await overview(); await overview();
      assert.equal((await one("select count(*)::int n from public.notifications")).n,count);
    });
    let paidTx;
    await t.test("Mark as Paid creates exactly one atomic expense and protects its linkage", async () => {
      const request=randomUUID();
      paidTx=(await rpc("record_recurring_payment",[dueOccurrence.id,request,"100",today,null])).value;
      assert.equal((await rpc("record_recurring_payment",[dueOccurrence.id,request,"100",today,null])).value,paidTx);
      assert.equal((await one("select count(*)::int n from public.transactions where transaction_id=$1",[paidTx])).n,1);
      await assert.rejects(rpc("record_recurring_payment",[dueOccurrence.id,randomUUID(),"100",today,null]),e=>e.code==='23514');
      await assert.rejects(db.query("update public.transactions set amount=99 where transaction_id=$1",[paidTx]),e=>e.code==='23514');
      await assert.rejects(db.query("update public.transactions set deleted_at=now() where transaction_id=$1",[paidTx]),e=>e.code==='23514');
      assert.equal((await overview()).balances[0].total,"900");
    });
    await t.test("existing expenses link once without another deduction; insufficient funds roll back", async () => {
      const next=(await one("select id from public.payment_occurrences where payment_id=$1 and status='PENDING' order by due_date limit 1",[schedule])).id;
      const expense=randomUUID();
      await db.query("insert into public.transactions(transaction_id,user_id,bank_id,activity,amount,transaction_type) values($1,$2,$3,'Existing',50,'Expense')",[expense,owner,bank]);
      const before=(await one("select count(*)::int n from public.transactions")).n;
      await assert.rejects(rpc("record_recurring_payment",[next,randomUUID(),"50",today,income]),e=>e.code==='23514');
      await assert.rejects(rpc("record_recurring_payment",[next,randomUUID(),"50",await shifted(1),null]),e=>e.code==='23514');
      await rpc("record_recurring_payment",[next,randomUUID(),"50",today,expense]);
      assert.equal((await one("select count(*)::int n from public.transactions")).n,before);
      const another=(await one("select id from public.payment_occurrences where payment_id=$1 and status='PENDING' order by due_date limit 1",[schedule])).id;
      await assert.rejects(rpc("record_recurring_payment",[another,randomUUID(),"50",today,expense]),e=>e.code==='23505');
      const rGoal=randomUUID(); await createGoal(rGoal,"800","900");
      await assert.rejects(rpc("record_recurring_payment",[another,randomUUID(),"100",today,null]),e=>e.code==='23514');
      assert.equal((await one("select status from public.payment_occurrences where id=$1",[another])).status,"PENDING");
      assert.equal((await one("select count(*)::int n from public.transactions")).n,before);
      await rpc("cancel_savings_goal",[rGoal,await version("savings_goals",rGoal)]);
    });
    await t.test("pause/resume and edits preserve obligations and reanchor future dates", async () => {
      await rpc("set_recurring_status",[schedule,"PAUSED",await version("recurring_payments",schedule),null]);
      const before=(await one("select count(*)::int n from public.payment_occurrences where payment_id=$1",[schedule])).n;
      await overview();assert.equal((await one("select count(*)::int n from public.payment_occurrences where payment_id=$1",[schedule])).n,before);
      const restart=await shifted(10);
      await rpc("set_recurring_status",[schedule,"ACTIVE",await version("recurring_payments",schedule),restart]);
      assert.equal((await one("select count(*)::int n from public.payment_occurrences where payment_id=$1 and due_date=$2 and status='PENDING'",[schedule,restart])).n,1);
      const unpaid=(await one("select count(*)::int n from public.payment_occurrences where payment_id=$1 and due_date<$2 and status='PENDING'",[schedule,today])).n;
      await rpc("save_recurring_payment",[schedule,bank,"Updated payment","New future dates","120","QUARTERLY",await shifted(20),7,await version("recurring_payments",schedule)]);
      assert.equal((await one("select count(*)::int n from public.payment_occurrences where payment_id=$1 and due_date<$2 and status='PENDING'",[schedule,today])).n,unpaid);
    });
    await t.test("notification transitions reset unread once while retaining a single notification", async () => {
      const occurrence=(await one("select id from public.payment_occurrences where payment_id=$1 and status='PENDING' order by due_date limit 1",[upcomingSchedule])).id;
      await rpc("read_planning_notifications",[(await one("select id from public.notifications where occurrence_id=$1",[occurrence])).id,false]);
      await db.exec("reset role");await db.query("update public.payment_occurrences set due_date=$1 where id=$2",[today,occurrence]);
      await as(owner);await overview();
      let notice=await one("select id,kind,read_at from public.notifications where occurrence_id=$1",[occurrence]);
      assert.equal(notice.kind,'DUE');assert.equal(notice.read_at,null);
      await rpc("read_planning_notifications",[notice.id,false]);
      const yesterday=await shifted(-1);
      await db.exec("reset role");await db.query("update public.payment_occurrences set due_date=$1 where id=$2",[yesterday,occurrence]);
      await as(owner);await overview();
      notice=await one("select kind,read_at from public.notifications where occurrence_id=$1",[occurrence]);
      assert.equal(notice.kind,'OVERDUE');assert.equal(notice.read_at,null);
      assert.equal((await one("select count(*)::int n from public.notifications where occurrence_id=$1",[occurrence])).n,1);
    });
    await t.test("read receipts are owner-scoped and cancellation/history/archival are safe", async () => {
      await rpc("read_planning_notifications",[null,true]); assert.equal((await overview()).unread,0);
      await assert.rejects(db.query("update public.banks set archived_at=now() where id=$1",[bank]),e=>e.code==='23514');
      for(const s of (await db.query("select id,updated_at::text as version from public.recurring_payments where status<>'CANCELLED'")).rows)
        await rpc("set_recurring_status",[s.id,"CANCELLED",s.version,null]);
      await db.query("update public.banks set archived_at=now() where id=$1",[bank]);
      await assert.rejects(createGoal(randomUUID()),e=>e.code==='42501');
      const pending=(await one("select id from public.payment_occurrences where status='PENDING' limit 1")).id;
      await assert.rejects(rpc("record_recurring_payment",[pending,randomUUID(),"1",today,null]),e=>e.code==='42501');
      await assert.rejects(db.query("delete from public.banks where id=$1",[bank]),e=>e.code==='42501');
      assert.equal((await one("select count(*)::int n from public.transactions where transaction_id=$1",[paidTx])).n,1);
    });
    await t.test("other users, admins, anonymous clients and suspended sessions cannot access private plans", async () => {
      for(const id of [other,admin]){
        await as(id);
        for(const table of ['savings_goals','goal_allocations','recurring_payments','payment_occurrences','notifications'])assert.equal((await one(`select count(*)::int n from public.${table}`)).n,0);
        await assert.rejects(rpc("allocate_savings",[goal,randomUUID(),"1",false]),e=>e.code==='42501');
      }
      await assert.rejects(rpc("planning_data"),e=>e.code==='42501');
      await as(unverified);await assert.rejects(rpc("planning_data"),e=>e.code==='42501');
      for(const role of ['anon','service_role']){await as(owner,role);await assert.rejects(rpc("planning_data"),e=>e.code==='42501');}
      await db.exec("reset role");await db.query("update public.account_roles set status='SUSPENDED' where user_id=$1",[owner]);
      await as(owner);assert.equal((await one("select count(*)::int n from public.savings_goals")).n,0);await assert.rejects(rpc("planning_data"),e=>e.code==='42501');
      await assert.rejects(db.query("insert into public.savings_goals(id) values($1)",[randomUUID()]),e=>e.code==='42501');
    });
    await t.test("account deletion cleans new records atomically and preserves other users/admin audit", async () => {
      await db.exec("reset role");await db.query("delete from auth.users where id=$1",[owner]);
      for(const table of ['savings_goals','goal_allocations','recurring_payments','payment_occurrences','notifications','banks','transactions'])assert.equal((await one(`select count(*)::int n from public.${table} where user_id=$1`,[owner])).n,0);
      assert.equal((await one("select count(*)::int n from public.banks where user_id=$1",[other])).n,1);
      await assert.rejects(db.query("delete from auth.users where id=$1",[admin]),e=>e.code==='42501');
    });
  } finally { await db.close(); }
});
