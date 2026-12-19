import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

test('savings purchases and optional reminders preserve accounting, authorization and history', { timeout:120000 }, async t=>{
 const db=new PGlite(), owner=randomUUID(),other=randomUUID(),admin=randomUUID(),bank=randomUUID(),income=randomUUID(),goal=randomUUID(),reserve=randomUUID();
 const one=async(q,args=[])=>(await db.query(q,args)).rows[0];
 const rpc=async(name,args=[])=>(await one(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) v`,args)).v;
 const as=async(id,role='authenticated')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role '+role)};
 const totals=async()=>(await rpc('planning_overview')).balances.find(b=>b.bank_id===bank);
 const version=async id=>(await one('select updated_at::text v from public.savings_goals where id=$1',[id])).v;
 try{
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
 create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),email_confirmed_at timestamptz,is_anonymous boolean default false,raw_user_meta_data jsonb default '{}');
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth to anon,authenticated,service_role;`);
 for(const id of [owner,other,admin])await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id,id+'@example.invalid']);
 const migration='20261219000000_savings_purchases_reminders.sql';
 for(const file of fs.readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')&&f!==migration).sort())await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
 for(const [id,name] of [[owner,'owner'],[other,'other'],[admin,'admin']])await db.query('insert into public.profiles(user_id,full_name,username) values($1,$2,$2)',[id,name]);
 await db.query("select private.set_account_role($1,'ADMIN')",[admin]);
 await db.query("insert into public.banks(id,user_id,name) values($1,$2,'Personal')",[bank,owner]);
 await as(owner);await db.query("insert into public.transactions(transaction_id,user_id,bank_id,activity,amount,transaction_type) values($1,$2,$3,'Income',10000,'Income')",[income,owner,bank]);
 const today=(await one("select (statement_timestamp() at time zone 'Asia/Kolkata')::date::text d")).d;
 const shifted=async n=>(await one('select ($1::date+$2::int)::text d',[today,n])).d;
 await rpc('save_savings_goal',[goal,bank,'Laptop','','2000',await shifted(30),'2000',null]);
 await rpc('save_savings_goal',[reserve,bank,'Emergency','','1000',await shifted(30),'500',null]);
 const before=await totals();await db.exec('reset role');await db.exec(fs.readFileSync('supabase/migrations/'+migration,'utf8'));await as(owner);
 const request=randomUUID();
 await t.test('migration changes no money and saving only reserves existing funds',async()=>{
  const after=await totals();assert.equal(after.total,before.total);assert.equal(after.reserved,'2500');assert.equal(after.available,'7500');
  assert.equal((await rpc('planning_data')).savings_enhancements,true);
  assert.equal((await one("select count(*)::int n from public.transactions where transaction_type='Expense'")).n,0);
  assert.equal((await one('select reminder_days from public.savings_goals where id=$1',[goal])).reminder_days,null);
 });
 await t.test('purchase and release commit once; retries never create a second expense',async()=>{
  await Promise.all([rpc('use_savings',[goal,request,'600',today,'Laptop deposit']),rpc('use_savings',[goal,request,'600',today,'Laptop deposit'])]);
  const b=await totals();assert.equal(b.total,'9400');assert.equal(b.reserved,'1900');assert.equal(b.available,'7500');
  assert.equal((await one("select count(*)::int n from public.transactions where transaction_type='Expense'")).n,1);
  assert.equal((await one("select count(*)::int n from public.goal_allocations where kind='PURCHASE'")).n,1);
  assert.equal((await one('select saved_amount::text amount from public.savings_goals where id=$1',[goal])).amount,'1400');
  for(const args of [[goal,request,'601',today,'Laptop deposit'],[reserve,request,'600',today,'Laptop deposit'],[goal,request,'600',today,'Changed']])await assert.rejects(rpc('use_savings',args),e=>e.code==='23514');
  await assert.rejects(rpc('allocate_savings',[goal,request,'600',true]),e=>e.code==='23514');
 });
 await t.test('overspending, future dates and transaction collisions roll back all writes',async()=>{
  const snapshot=await totals(),g=await one('select saved_amount::text a,updated_at::text v from public.savings_goals where id=$1',[reserve]);
  await assert.rejects(rpc('use_savings',[reserve,randomUUID(),'501',today,'Too much']),e=>e.code==='23514');
  for(const amount of ['0','-1','0.001','NaN','Infinity'])await assert.rejects(rpc('use_savings',[reserve,randomUUID(),amount,today,'Invalid']),e=>e.code==='23514');
  await assert.rejects(rpc('use_savings',[reserve,randomUUID(),'10',await shifted(1),'Future']),e=>e.code==='23514');
  await assert.rejects(rpc('use_savings',[reserve,income,'10',today,'Collision']),e=>e.code==='23514');
  assert.deepEqual(await totals(),snapshot);assert.deepEqual(await one('select saved_amount::text a,updated_at::text v from public.savings_goals where id=$1',[reserve]),g);
 });
 await t.test('linked purchase details and deletion cannot undo the reservation/expense pairing',async()=>{
  for(const [field,value] of [['amount','1'],['activity','Changed'],['transaction_date',await shifted(-1)],['deleted_at',new Date().toISOString()],['transaction_type','Income']])await assert.rejects(db.query(`update public.transactions set ${field}=$1 where transaction_id=$2`,[value,request]),e=>e.code==='23514');
  await db.exec('reset role');await assert.rejects(db.query('delete from public.transactions where transaction_id=$1',[request]),e=>e.code==='23514');await as(owner);
  assert.equal((await totals()).total,'9400');
 });
 await t.test('using remaining savings closes the goal and protects other goals',async()=>{
  await rpc('use_savings',[goal,randomUUID(),'1400',today,'Laptop balance']);
  assert.deepEqual(await one('select status,saved_amount::text amount from public.savings_goals where id=$1',[goal]),{status:'USED',amount:'0'});
  const b=await totals();assert.equal(b.total,'8000');assert.equal(b.reserved,'500');assert.equal(b.available,'7500');
  await assert.rejects(rpc('allocate_savings',[goal,randomUUID(),'1',false]),e=>e.code==='42501');
  await assert.rejects(rpc('use_savings',[goal,randomUUID(),'1',today,'Retry with new ID']),e=>e.code==='42501');
  await assert.rejects(rpc('save_savings_goal',[goal,bank,'Edit used','','2000',today,'0',await version(goal)]),e=>e.code==='23514');
 });
 await t.test('deadline reminders are opt-in, idempotent, become overdue and yield to completion',async()=>{
  const id=randomUUID(),disabled=randomUUID();
  await rpc('save_savings_goal_v2',[id,bank,'Deadline','','200',await shifted(3),'0',null,3]);
  await rpc('save_savings_goal_v2',[id,bank,'Deadline','','200',await shifted(3),'0',null,3]);
  await rpc('save_savings_goal_v2',[disabled,bank,'No reminder','','200',today,'0',null,null]);
  await rpc('planning_overview');let n=await one('select * from public.notifications where goal_id=$1',[id]);assert.equal(n.kind,'GOAL_UPCOMING');
  assert.equal((await one('select count(*)::int n from public.notifications where goal_id=$1',[disabled])).n,0);
  await rpc('read_planning_notifications',[n.id,false]);await rpc('planning_overview');assert.notEqual((await one('select read_at from public.notifications where goal_id=$1',[id])).read_at,null);
  await rpc('save_savings_goal_v2',[id,bank,'Deadline','','200',today,'0',await version(id),3]);await rpc('planning_overview');n=await one('select * from public.notifications where goal_id=$1',[id]);assert.equal(n.kind,'GOAL_DUE');assert.equal(n.read_at,null);
  await rpc('save_savings_goal_v2',[id,bank,'Deadline','','200',await shifted(-1),'0',await version(id),3]);await rpc('planning_overview');assert.equal((await one('select kind from public.notifications where goal_id=$1',[id])).kind,'GOAL_OVERDUE');
  await rpc('allocate_savings',[id,randomUUID(),'200',false]);await rpc('planning_overview');n=await one('select * from public.notifications where goal_id=$1',[id]);assert.equal(n.kind,'GOAL_COMPLETED');assert.match(n.title,/target reached/);assert.equal(n.read_at,null);
  assert.equal((await one('select count(*)::int n from public.notifications where goal_id=$1',[id])).n,1);
  await rpc('save_savings_goal_v2',[disabled,bank,'No reminder','','200',today,'0',await version(disabled),0]);await rpc('planning_overview');
  await rpc('save_savings_goal_v2',[disabled,bank,'No reminder','','200',today,'0',await version(disabled),null]);await rpc('planning_overview');assert.notEqual((await one('select read_at from public.notifications where goal_id=$1',[disabled])).read_at,null);
  await assert.rejects(rpc('save_savings_goal_v2',[randomUUID(),bank,'Invalid','','100',today,'0',null,2]),e=>e.code==='23514');
 });
 await t.test('other users, admins, anonymous and suspended users cannot spend or read savings',async()=>{
  for(const [id,role] of [[other,'authenticated'],[admin,'authenticated'],[owner,'anon']]){await as(id,role);await assert.rejects(rpc('use_savings',[reserve,randomUUID(),'1',today,'Denied']),e=>e.code==='42501');}
  await db.exec('reset role');await db.query("update public.account_roles set status='SUSPENDED' where user_id=$1",[owner]);await as(owner);await assert.rejects(rpc('use_savings',[reserve,randomUUID(),'1',today,'Denied']),e=>e.code==='42501');
  await db.exec('reset role');await db.query("update public.account_roles set status='ACTIVE' where user_id=$1",[owner]);await as(owner);
 });
 await t.test('Auth account cleanup removes linked purchases in the correct order',async()=>{
  await db.exec('reset role');await db.query('delete from auth.users where id=$1',[owner]);
  assert.equal((await one('select count(*)::int n from public.goal_allocations where user_id=$1',[owner])).n,0);
  assert.equal((await one('select count(*)::int n from public.transactions where user_id=$1',[owner])).n,0);
 });
 }finally{await db.close();}
});
