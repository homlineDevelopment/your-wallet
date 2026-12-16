import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

test("phone aliases are unique, private, atomic and independent of editable metadata", { timeout: 120000 }, async () => {
  const db = new PGlite();
  const existing = randomUUID(), owner = randomUUID(), other = randomUUID(), pending = randomUUID();
  async function as(id, role="authenticated") {
    await db.exec("reset role"); await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]); await db.exec(`set role ${role}`);
  }
  const one = async (q,args=[]) => (await db.query(q,args)).rows[0];
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
      create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),email_confirmed_at timestamptz,is_anonymous boolean default false,raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated,service_role;`);
    await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'existing@example.invalid',now())",[existing]);
    for(const f of fs.readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')).sort()) await db.exec(fs.readFileSync(`supabase/migrations/${f}`,'utf8'));
    assert.equal((await one("select count(*)::int n from private.phone_login_identifiers")).n,0);
    await db.query("insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values($1,'owner@example.invalid',now(),$2),($3,'other@example.invalid',now(),'{}'),($4,'pending@example.invalid',null,$5)", [owner,JSON.stringify({phone:'+919876543210'}),other,pending,JSON.stringify({phone:'+919876543211'})]);
    const duplicate = randomUUID();
    await assert.rejects(db.query("insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values($1,'duplicate@example.invalid',now(),$2)",[duplicate,JSON.stringify({phone:'+919876543210'})]),e=>e.code==='23505');
    assert.equal((await one("select count(*)::int n from auth.users where id=$1",[duplicate])).n,0);
    await as(owner);
    assert.equal((await one("select public.my_phone_login() n")).n,'+919876543210');
    await assert.rejects(db.query("select public.resolve_phone_login('+919876543210')"),e=>e.code==='42501');
    await assert.rejects(db.query("select * from private.phone_login_identifiers"),e=>e.code==='42501');
    await as(owner,'anon'); await assert.rejects(db.query("select public.my_phone_login()"),e=>e.code==='42501');
    await as(owner,'service_role');
    assert.equal((await one("select public.resolve_phone_login('+919876543210') n")).n,'owner@example.invalid');
    assert.equal((await one("select public.resolve_phone_login('+919876543211') n")).n,null);
    await db.exec('reset role');
    await db.query("update auth.users set email='changed@example.invalid',raw_user_meta_data=$1 where id=$2",[JSON.stringify({phone:'+919876543299'}),owner]);
    await as(owner,'service_role');
    assert.equal((await one("select public.resolve_phone_login('+919876543210') n")).n,'changed@example.invalid');
    assert.equal((await one("select public.resolve_phone_login('+919876543299') n")).n,null);
    await as(other);
    await assert.rejects(db.query("select public.set_my_phone_login('+919876543210')"),e=>e.code==='23505');
    await db.query("select public.set_my_phone_login('+12025550123')");
    assert.equal((await one("select public.my_phone_login() n")).n,'+12025550123');
    await as(existing);await db.query("select public.set_my_phone_login('+919876543222')");
    await db.exec('reset role');await db.query("update public.account_roles set status='SUSPENDED' where user_id=$1",[existing]);
    await as(existing);await assert.rejects(db.query("select public.set_my_phone_login('+919876543223')"),e=>e.code==='42501');
    await as(owner);
    await assert.rejects(db.query("select * from public.admin_list_users_with_phone()"), e=>e.code==='42501');
    await as(owner,'anon');
    await assert.rejects(db.query("select * from public.admin_list_users_with_phone()"), e=>e.code==='42501');
    await db.exec('reset role');
    await db.query("select private.set_account_role($1,'ADMIN')",[other]);
    await as(other);
    const directory = (await db.query("select * from public.admin_list_users_with_phone('',null,null,2,0)")).rows;
    assert.equal(directory.length,2);
    const entry = await one("select * from public.admin_list_users_with_phone('changed@example.invalid')");
    assert.equal(entry.phone,'+919876543210');
    assert.equal(entry.total_count,1);
    await db.exec('reset role');
    await db.query("update public.account_roles set status='ACTIVE' where user_id=$1",[existing]);
    await db.query("select private.set_account_role($1,'ADMIN')",[existing]);
    await db.query("update public.account_roles set status='SUSPENDED' where user_id=$1",[other]);
    await as(other);
    await assert.rejects(db.query("select * from public.admin_list_users_with_phone()"), e=>e.code==='42501');
    await db.exec('reset role');await db.query("delete from auth.users where id=$1",[owner]);
    assert.equal((await one("select count(*)::int n from private.phone_login_identifiers where user_id=$1",[owner])).n,0);
    assert.equal((await one("select count(*)::int n from private.phone_login_identifiers where user_id=$1",[other])).n,1);
  } finally { await db.close(); }
});
