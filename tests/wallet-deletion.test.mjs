import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const admin = "aaaaaaaa-0000-4000-8000-000000000001";
const owner = "bbbbbbbb-0000-4000-8000-000000000002";
const other = "cccccccc-0000-4000-8000-000000000003";
const wallet = "dddddddd-0000-4000-8000-000000000004";
const kept = "eeeeeeee-0000-4000-8000-000000000005";
const folder = "ffffffff-0000-4000-8000-000000000006";
const tx = "11111111-0000-4000-8000-000000000007";

test("wallet deletion is owner-only, atomic and complete; Auth deletion cleans all linked records and protects admins", async () => {
  const db = new PGlite();
  async function asUser(id, role = "authenticated") {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
    await db.exec(`set role ${role}`);
  }
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
      create table auth.users (id uuid primary key, email text, created_at timestamptz default now(),
        email_confirmed_at timestamptz, is_anonymous boolean default false, raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to anon, authenticated, service_role;
      insert into auth.users (id,email,email_confirmed_at) values
        ('${admin}','admin@example.invalid',now()), ('${owner}','owner@example.invalid',now()), ('${other}','other@example.invalid',now());
    `);
    for (const file of fs.readdirSync("supabase/migrations").filter(f => f.endsWith(".sql")).sort())
      await db.exec(fs.readFileSync(`supabase/migrations/${file}`, "utf8"));
    await db.exec(`
      insert into public.profiles (user_id,full_name,username) values
        ('${admin}','Admin','admin'), ('${owner}','Owner','owner'), ('${other}','Other','other');
      select private.set_account_role('${admin}','ADMIN');
      insert into public.banks (id,user_id,name) values ('${wallet}','${owner}','Delete me'), ('${kept}','${owner}','Keep me');
      insert into public.folders (id,user_id,bank_id,name,folder_type) values ('${folder}','${owner}','${wallet}','Legacy','Personal');
      insert into public.transactions (transaction_id,user_id,bank_id,folder_id,activity,amount,transaction_type)
        values ('${tx}','${owner}','${wallet}','${folder}','Record',100,'Income');
    `);
    await asUser(other);
    assert.equal((await db.query("update public.banks set name='Not mine' where id=$1 returning id", [wallet])).rows.length, 0);
    await asUser(owner);
    assert.equal((await db.query("update public.banks set name='Renamed wallet' where id=$1 returning name", [wallet])).rows[0].name, "Renamed wallet");
    assert.equal((await db.query("select * from public.transactions where transaction_id=$1 and bank_id=$2", [tx, wallet])).rows.length, 1);
    assert.equal((await db.query("select name from public.banks where id=$1", [kept])).rows[0].name, "Keep me");
    await asUser(other);
    await assert.rejects(db.query("select public.delete_own_wallet($1)", [wallet]), e => e.code === "42501");
    await assert.rejects(db.query("select public.admin_user_count()"), e => e.code === "42501");
    await assert.rejects(db.query("select public.admin_account_target($1)", [owner]), e => e.code === "42501");
    await asUser(owner, "anon");
    await assert.rejects(db.query("select public.delete_own_wallet($1)", [wallet]), e => e.code === "42501");
    await asUser(owner, "service_role");
    await assert.rejects(db.query("select public.delete_own_wallet($1)", [wallet]), e => e.code === "42501");
    await db.exec(`reset role; update public.account_roles set status='SUSPENDED' where user_id='${owner}'`);
    await asUser(owner);
    assert.equal((await db.query("update public.banks set name='Suspended rename' where id=$1 returning id", [wallet])).rows.length, 0);
    await assert.rejects(db.query("select public.delete_own_wallet($1)", [wallet]), e => e.code === "42501");
    await db.exec(`reset role; update public.account_roles set status='ACTIVE' where user_id='${owner}'`);
    await asUser(admin);
    assert.equal(Number((await db.query("select public.admin_user_count() as n")).rows[0].n), 3);
    assert.equal((await db.query("select public.admin_account_target($1) as email", [owner])).rows[0].email, "owner@example.invalid");
    await assert.rejects(db.query("select public.admin_account_target($1)", [admin]), e => e.code === "42501");

    // An error after child deletes must restore the wallet AND all its records.
    await db.exec(`reset role; create function private.test_stop_delete() returns trigger language plpgsql as $$
      begin raise exception 'test failure'; end; $$;
      create trigger test_stop_delete before delete on public.banks for each row execute function private.test_stop_delete();`);
    await asUser(owner);
    await assert.rejects(db.query("select public.delete_own_wallet($1)", [wallet]));
    await db.exec("reset role");
    assert.equal((await db.query("select * from public.transactions where transaction_id=$1", [tx])).rows.length, 1);
    await db.exec("drop trigger test_stop_delete on public.banks");
    await asUser(owner);
    await assert.rejects(db.query("delete from public.banks where id=$1", [wallet]), e => e.code === "42501");
    await db.query("select public.delete_own_wallet($1)", [wallet]);
    await db.exec("reset role");
    for (const [table, column, id] of [["banks","id",wallet],["folders","id",folder],["transactions","transaction_id",tx]])
      assert.equal((await db.query(`select * from public.${table} where ${column}=$1`, [id])).rows.length, 0);
    assert.equal((await db.query("select * from public.activity_logs where entity_id=any($1::uuid[])", [[wallet,folder,tx]])).rows.length, 0);
    assert.equal((await db.query("select * from public.banks where id=$1", [kept])).rows.length, 1);

    // Auth API's underlying DELETE triggers transactional application cleanup.
    await db.query("delete from auth.users where id=$1", [owner]);
    for (const table of ["profiles","banks","folders","transactions","categories","activity_logs","account_roles"])
      assert.equal((await db.query(`select * from public.${table} where user_id=$1`, [owner])).rows.length, 0, table);
    assert.equal((await db.query("select * from public.profiles where user_id=$1", [other])).rows.length, 1);
    assert.ok((await db.query("select * from public.admin_activity_log where target_user_id=$1", [owner])).rows.length > 0);
    await assert.rejects(db.query("delete from auth.users where id=$1", [admin]), e => e.code === "42501");
    await asUser(owner);
    await assert.rejects(db.query("select public.delete_own_wallet($1)", [kept]), e => e.code === "42501");
  } finally { await db.close(); }
});
