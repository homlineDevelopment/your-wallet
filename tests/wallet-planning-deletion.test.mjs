import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

test('owner can delete a funded wallet with reservations, purchases and pending/paid schedules atomically', {timeout:120000}, async()=>{
 const db=new PGlite();
 const owner=randomUUID(),other=randomUUID(),wallet=randomUUID(),kept=randomUUID(),otherBank=randomUUID();
 const goal=randomUUID(),active=randomUUID(),used=randomUUID(),keptGoal=randomUUID(),otherGoal=randomUUID(),purchase=randomUUID(),schedule=randomUUID(),paidSchedule=randomUUID();
 const one=async(q,args=[])=>(await db.query(q,args)).rows[0];
 const rpc=async(name,args=[])=>(await one(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) v`,args)).v;
 const as=async(id,role='authenticated')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role '+role)};
 const tables=['banks','folders','transactions','savings_goals','goal_allocations','recurring_payments','payment_occurrences','notifications','activity_logs'];
 const snapshot=async()=>Object.fromEntries(await Promise.all(tables.map(async table=>[table,(await one(`select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb) d from public.${table} t`)).d])));
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
    create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),email_confirmed_at timestamptz,is_anonymous boolean default false,raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to anon,authenticated,service_role;`);
  const migration='20261222000000_delete_wallet_with_planning.sql';
  for(const file of fs.readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')&&f!==migration).sort())await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
  for(const [id,name] of [[owner,'owner'],[other,'other']]){
   await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id,name+'@example.invalid']);
   await db.query('insert into public.profiles(user_id,full_name,username) values($1,$2,$2)',[id,name]);
  }
  await db.query("insert into public.banks(id,user_id,name) values($1,$2,'Delete'),($3,$2,'Keep'),($4,$5,'Other')",[wallet,owner,kept,otherBank,other]);
  for(const [id,bank,amount] of [[owner,wallet,'1000'],[owner,kept,'77'],[other,otherBank,'88']])await db.query("insert into public.transactions(transaction_id,user_id,bank_id,activity,amount,transaction_type) values($1,$2,$3,'Income',$4,'Income')",[bank===wallet?kept:randomUUID(),id,bank,amount]);
  const today=(await one("select (statement_timestamp() at time zone 'Asia/Kolkata')::date::text d")).d;
  await as(owner);
  for(const [id,bank,target,initial] of [[goal,wallet,'100','100'],[active,wallet,'200','50'],[used,wallet,'50','50'],[keptGoal,kept,'20','5']])await rpc('save_savings_goal',[id,bank,'Goal','',target,today,initial,null]);
  await rpc('use_savings',[used,purchase,'50',today,'Purchase']);
  for(const [id,amount] of [[schedule,'100'],[paidSchedule,'10']])await rpc('save_recurring_payment',[id,wallet,'Schedule','',amount,'MONTHLY',today,3,null]);
  const occurrence=(await one('select id from public.payment_occurrences where payment_id=$1 and due_date=$2',[paidSchedule,today])).id;
  await rpc('record_recurring_payment',[occurrence,randomUUID(),'10',today,null]);
  await as(other);await rpc('save_savings_goal',[otherGoal,otherBank,'Other goal','','20',today,'6',null]);
  await db.exec('reset role');const beforeMigration=await snapshot();await db.exec(fs.readFileSync('supabase/migrations/'+migration,'utf8'));assert.deepEqual(await snapshot(),beforeMigration);
  await as(other);await assert.rejects(rpc('delete_own_wallet',[wallet]),e=>e.code==='42501');
  for(const role of ['anon','service_role']){await as(owner,role);await assert.rejects(rpc('delete_own_wallet',[wallet]),e=>e.code==='42501');}
  await db.exec('reset role');await db.query("update public.account_roles set status='SUSPENDED' where user_id=$1",[owner]);await as(owner);await assert.rejects(rpc('delete_own_wallet',[wallet]),e=>e.code==='42501');
  await db.exec('reset role');await db.query("update public.account_roles set status='ACTIVE' where user_id=$1",[owner]);
  const original=await snapshot();
  await db.exec(`create function private.test_wallet_delete_failure() returns trigger language plpgsql as $$ begin raise exception 'Deliberate rollback test'; end $$;
    create trigger test_wallet_delete_failure before delete on public.banks for each row execute function private.test_wallet_delete_failure();`);
  await as(owner);await assert.rejects(rpc('delete_own_wallet',[wallet]),/Deliberate rollback test/);
  await db.exec('reset role');assert.deepEqual(await snapshot(),original);await db.exec('drop trigger test_wallet_delete_failure on public.banks');
  await as(owner);const summary=(await rpc('planning_overview')).balances.find(b=>b.bank_id===wallet);assert.equal(summary.total,'940');assert.equal(summary.reserved,'150');
  await assert.rejects(db.query('delete from public.banks where id=$1',[wallet]),e=>e.code==='42501');
  await rpc('delete_own_wallet',[wallet]);
  await db.exec('reset role');const after=await snapshot();
  for(const table of ['transactions','savings_goals','goal_allocations','recurring_payments','payment_occurrences']){
   assert.equal(after[table].filter(r=>r.bank_id===wallet).length,0,table);
   assert.deepEqual(after[table].filter(r=>r.bank_id!==wallet),original[table].filter(r=>r.bank_id!==wallet),table+' remaining records');
  }
  assert.equal(after.banks.some(b=>b.id===wallet),false);assert.equal(after.banks.length,2);
  assert.deepEqual(after.notifications,original.notifications.filter(n=>![goal,active,used].includes(n.goal_id)&&!original.payment_occurrences.some(p=>p.bank_id===wallet&&p.id===n.occurrence_id)));
  assert.equal(after.goal_allocations.find(a=>a.goal_id===keptGoal).amount,5);
  assert.equal(after.goal_allocations.find(a=>a.goal_id===otherGoal).amount,6);
  const removedTransactions=original.transactions.filter(t=>t.bank_id===wallet).map(t=>t.transaction_id);
  assert.deepEqual(after.activity_logs,original.activity_logs.filter(a=>!(a.entity_type==='banks'&&a.entity_id===wallet)&&!(a.entity_type==='transactions'&&removedTransactions.includes(a.entity_id))));
  assert.ok(after.activity_logs.some(a=>a.entity_type==='banks'&&a.entity_id===kept));
  assert.equal((await one('select count(*)::int n from public.profiles')).n,2);
 }finally{await db.close();}
});
