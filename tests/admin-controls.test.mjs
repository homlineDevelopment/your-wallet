// Exercises the finalized migration only in an isolated in-memory PostgreSQL instance.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const admin = "aaaaaaaa-0000-4000-8000-000000000001";
const user = "bbbbbbbb-0000-4000-8000-000000000002";
const peer = "cccccccc-0000-4000-8000-000000000003";
const bank = "dddddddd-0000-4000-8000-000000000004";
const transaction = "eeeeeeee-0000-4000-8000-000000000005";
const read = path => fs.readFileSync(path, "utf8");

test("admin controls enforce aggregate privacy, audit integrity, last-admin protection and suspension for existing JWTs", async () => {
  const db = new PGlite();
  async function asUser(id, role = "authenticated") {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
    await db.exec(`set role ${role}`);
  }
  async function denied(statement, params = []) {
    await assert.rejects(db.query(statement, params), error => error.code === "42501");
  }
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create role supabase_auth_admin; create schema auth;
      create table auth.users (id uuid primary key, email text, created_at timestamptz default now(),
        email_confirmed_at timestamptz, is_anonymous boolean default false, raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to anon, authenticated, service_role, supabase_auth_admin;
      grant insert, select on auth.users to supabase_auth_admin;
      insert into auth.users (id, email, email_confirmed_at) values
        ('${admin}', 'operator@example.invalid', now()), ('${user}', 'member@example.invalid', now()),
        ('${peer}', 'peer@example.invalid', now());
    `);
    for (const file of ["20261207000000_phase_1_core.sql", "20261208000000_banks_direct_transactions.sql",
      "20261209000000_username_login_lookup.sql", "20261209010000_account_roles.sql"]) {
      await db.exec(read(`supabase/migrations/${file}`));
    }
    await db.exec(`
      insert into public.profiles (user_id, full_name, username) values
        ('${admin}', 'Operator', 'operator'), ('${user}', 'Member', 'member'), ('${peer}', 'Peer', 'peer');
      insert into public.banks (id, user_id, name) values ('${bank}', '${user}', 'Private bank');
      insert into public.transactions (transaction_id, user_id, bank_id, activity, amount, transaction_type)
        values ('${transaction}', '${user}', '${bank}', 'Private record', 123.45, 'Income');
      select private.set_account_role('${admin}', 'ADMIN');
      select private.set_account_role('${peer}', 'ADMIN');
    `);
    const policies = await db.query("select * from pg_policies order by tablename, policyname");
    const before = await db.query("select * from public.transactions");
    await db.exec("alter default privileges in schema public grant all on tables to anon, authenticated, service_role");
    await db.exec(read("supabase/migrations/20261209020000_admin_controls.sql"));
    await db.exec(read("supabase/migrations/20261229000000_admin_wallet_activity.sql"));
    assert.deepEqual((await db.query("select * from pg_policies order by tablename, policyname")).rows, policies.rows);
    assert.deepEqual((await db.query("select * from public.transactions")).rows, before.rows);
    assert.deepEqual((await db.query("select status from public.account_roles")).rows, Array(3).fill({ status: "ACTIVE" }));

    await asUser(user);
    await denied("select * from public.admin_wallet_activity()");
    assert.deepEqual((await db.query("select * from public.current_account_access()")).rows, [{ role: "USER", status: "ACTIVE" }]);
    for (const call of ["select public.admin_platform_overview()", "select * from public.admin_registration_growth()",
      "select * from public.admin_list_users()", "select * from public.admin_activity_history()",
      `select public.admin_set_user_status('${peer}', 'SUSPENDED', 'Spoof')`]) await denied(call);
    await denied("update public.account_roles set role = 'ADMIN' where user_id = $1", [user]);
    await denied("update public.account_roles set status = 'ACTIVE' where user_id = $1", [user]);

    await asUser(admin);
    const walletRows = (await db.query("select * from public.admin_wallet_activity()")).rows;
    assert.deepEqual(walletRows, [{ user_id: user, full_name: "Member", email: "member@example.invalid",
      status: "ACTIVE", total_count: 1, wallet_count: 1, transaction_count: 1, balance: "123.45" }]);
    assert.equal((await db.query("select * from public.admin_wallet_activity('peer')")).rows.length, 0);
    await db.exec(`begin; reset role;
      insert into public.banks(id,user_id,name) values
        (gen_random_uuid(),'${user}','Empty'), (gen_random_uuid(),'${user}','Archived');
      update public.banks set archived_at=now() where name='Archived';
      insert into public.transactions(transaction_id,user_id,bank_id,activity,amount,transaction_type)
        values (gen_random_uuid(),'${user}','${bank}','Expense',20.25,'Expense');
      set role authenticated;`);
    const changed = (await db.query("select wallet_count, transaction_count, balance from public.admin_wallet_activity()")).rows;
    assert.deepEqual(changed, [{ wallet_count: 2, transaction_count: 2, balance: "103.20" }]);
    await db.exec("rollback");
    const overview = (await db.query("select public.admin_platform_overview() as result")).rows[0].result;
    assert.deepEqual(overview, { total_registered_users: 3, active_users: 3, suspended_users: 0, total_banks: 1, total_transactions: 1 });
    assert.equal((await db.query("select * from public.transactions")).rows.length, 0);
    assert.equal((await db.query("select * from public.banks")).rows.length, 0);
    assert.equal((await db.query("select * from public.admin_registration_growth()")).rows.length, 12);
    const members = await db.query("select * from public.admin_list_users('member','ACTIVE','USER',25,0)");
    assert.equal(members.rows.length, 1);
    assert.equal(members.rows[0].email, "member@example.invalid");
    assert.deepEqual(Object.keys(members.rows[0]).sort(), ["user_id", "full_name", "username", "email", "role", "status", "registered_at", "email_verified", "total_count"].sort());
    await denied("select * from public.admin_activity_log");
    await denied("select public.admin_set_user_status($1, 'SUSPENDED', 'Self')", [admin]);
    await denied("select public.admin_set_user_status($1, 'SUSPENDED', 'Peer')", [peer]);
    await db.query("select public.admin_set_user_status($1, 'SUSPENDED', 'Policy review')", [user]);
    await db.query("select public.admin_set_user_status($1, 'SUSPENDED', 'Retry')", [user]);
    let history = (await db.query("select * from public.admin_activity_history()")).rows;
    assert.equal(history.length, 1);
    assert.equal(history[0].actor_user_id, admin);
    assert.equal(history[0].actor_source, "APP");
    assert.equal(history[0].reason, "Policy review");
    assert.equal(history[0].new_value, "SUSPENDED");
    await denied("delete from public.admin_activity_log");

    // Same sub claim and issued session: changing status, not expiring JWTs, denies access.
    await asUser(user);
    assert.deepEqual((await db.query("select * from public.current_account_access()")).rows, [{ role: "USER", status: "SUSPENDED" }]);
    for (const table of ["profiles", "banks", "folders", "categories", "transactions", "activity_logs", "account_roles"]) {
      assert.equal((await db.query(`select * from public.${table}`)).rows.length, 0, table);
    }
    await denied("insert into public.banks (user_id, name) values ($1, 'Suspended write')", [user]);
    await denied("select public.admin_platform_overview()");

    await asUser(admin);
    await db.query("select public.admin_set_user_status($1, 'ACTIVE', 'Review complete')", [user]);
    await asUser(user);
    assert.equal((await db.query("select * from public.transactions")).rows.length, 1);

    // Trusted SQL changes also leave an audit event; a suspended ADMIN loses RPC access.
    await db.exec(`reset role; update public.account_roles set status = 'SUSPENDED' where user_id = '${admin}';`);
    await asUser(admin);
    await denied("select public.admin_platform_overview()");
    await denied("select * from public.admin_list_users()");
    await denied("select * from public.admin_wallet_activity()");
    await asUser(peer);
    history = (await db.query("select * from public.admin_activity_history()")).rows;
    assert.ok(history.some(row => row.target_user_id === admin && row.actor_source === "SQL"));
    await db.exec("reset role");
    await denied("update public.account_roles set status = 'SUSPENDED' where user_id = $1", [peer]);
    await denied("select private.set_account_role($1, 'USER')", [peer]);
    await denied("delete from public.account_roles where user_id = $1", [peer]);

    await db.exec(`reset role; set role supabase_auth_admin;
      insert into auth.users (id, raw_user_meta_data) values ('ffffffff-0000-4000-8000-000000000006', '{"role":"ADMIN","status":"ACTIVE"}');
      reset role;`);
    assert.deepEqual((await db.query("select role, status from public.account_roles where user_id = 'ffffffff-0000-4000-8000-000000000006'")).rows, [{ role: "USER", status: "ACTIVE" }]);
    await asUser("", "anon");
    await denied("select * from public.admin_wallet_activity()");
    await denied("select public.admin_platform_overview()");
    await denied("select * from public.admin_activity_log");
    await db.exec("reset role");
    assert.deepEqual((await db.query("select * from public.transactions")).rows, before.rows);
  } finally { await db.close(); }
});
