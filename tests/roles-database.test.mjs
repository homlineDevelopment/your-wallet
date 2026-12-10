import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const sql = path => fs.readFileSync(path, "utf8");
const uid = "aaaaaaaa-0000-4000-8000-000000000001";
const second = "bbbbbbbb-0000-4000-8000-000000000002";
const fresh = "aaaaaaaa-0000-4000-8000-000000000003";

test("PostgreSQL migrations enforce role defaults, privileges and RLS without changing financial security", async () => {
  const db = new PGlite();
  try {
    // Minimal local Supabase Auth contract; no cloud credentials or live data.
    await db.exec(`
      create role anon; create role authenticated;
      create role service_role bypassrls; create role supabase_auth_admin;
      create schema auth;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz,
        is_anonymous boolean default false, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to anon, authenticated, service_role, supabase_auth_admin;
      grant execute on function auth.uid() to anon, authenticated;
      grant insert, select on auth.users to supabase_auth_admin;
      insert into auth.users (id, email_confirmed_at) values ('${uid}', now()), ('${second}', now());
    `);
    for (const migration of ["20261207000000_phase_1_core.sql", "20261208000000_banks_direct_transactions.sql", "20261209000000_username_login_lookup.sql"]) {
      await db.exec(sql(`supabase/migrations/${migration}`));
      if (migration === "20261207000000_phase_1_core.sql") {
        await db.exec(sql("supabase/verification/phase_1_security_checks.sql"));
      }
    }
    const policies = () => db.query("select * from pg_policies where schemaname = 'public' and tablename <> 'account_roles' order by tablename, policyname");
    const before = await policies();
    // Model Supabase projects that automatically grant API roles ALL on new tables.
    await db.exec("alter default privileges in schema public grant all on tables to anon, authenticated, service_role");
    await db.exec(sql("supabase/migrations/20261209010000_account_roles.sql"));
    assert.deepEqual((await policies()).rows, before.rows);
    assert.deepEqual((await db.query("select role from public.account_roles order by user_id")).rows, [{ role: "USER" }, { role: "USER" }]);
    // Signup is run as Auth's restricted DB role, with malicious editable metadata.
    await db.exec(`set role supabase_auth_admin;
      insert into auth.users (id, raw_user_meta_data) values ('${fresh}', '{"role":"ADMIN"}'); reset role;`);
    assert.deepEqual((await db.query("select role from public.account_roles where user_id = $1", [fresh])).rows, [{ role: "USER" }]);
    await assert.rejects(db.query("select private.set_account_role($1, 'ADMIN')", [fresh]), /verified/);
    await assert.rejects(db.query("select private.set_account_role($1, 'ROOT')", [uid]), /Role must/);
    await db.exec(sql("supabase/verification/account_roles_security_checks.sql"));
    // Existing financial constraints, owner isolation, triggers and grants still work.
    await db.exec(sql("supabase/verification/banks_direct_security_checks.sql"));
  } finally {
    await db.close();
  }
});
