-- READ-ONLY inspection after applying the migration.
-- SQL Editor normally uses postgres and bypasses RLS. Use the separate
-- phase_1_security_checks.sql script to exercise authenticated/anon roles.

-- Exactly these five application tables should exist, each with RLS enabled.
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('profiles','folders','categories','transactions','activity_logs')
  and c.relkind = 'r'
order by c.relname;

-- Expected: 13 policies; no DELETE policy; logs have SELECT only.
select tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('profiles','folders','categories','transactions','activity_logs')
order by tablename, cmd;

-- Effective rights: anon should have no access. Authenticated has SELECT;
-- writes use column grants, and there must be no hard-delete/log-write access.
select role_name, table_name,
  has_table_privilege(role_name, 'public.' || table_name, 'SELECT') as can_select,
  has_any_column_privilege(role_name, 'public.' || table_name, 'INSERT') as can_insert_any_column,
  has_any_column_privilege(role_name, 'public.' || table_name, 'UPDATE') as can_update_any_column,
  has_table_privilege(role_name, 'public.' || table_name, 'DELETE') as can_hard_delete
from (values ('anon'),('authenticated')) as roles(role_name)
cross join (values ('profiles'),('folders'),('categories'),('transactions'),('activity_logs')) as tables(table_name)
order by role_name, table_name;

-- Verify protected fields have no client write grants.
select has_column_privilege('authenticated','public.transactions','user_id','UPDATE') as can_change_owner,
  has_column_privilege('authenticated','public.transactions','created_at','UPDATE') as can_change_creation_time,
  has_column_privilege('authenticated','public.transactions','updated_at','UPDATE') as can_change_update_time,
  has_any_column_privilege('authenticated','public.activity_logs','INSERT') as can_forge_log;
-- Expected: all false.

select table_name, column_name, privilege_type
from information_schema.column_privileges
where table_schema = 'public' and grantee = 'authenticated'
  and table_name in ('profiles','folders','categories','transactions','activity_logs')
order by table_name, column_name, privilege_type;

select c.relname as table_name, con.conname,
  pg_get_constraintdef(con.oid) as definition
from pg_constraint con join pg_class c on c.oid = con.conrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('profiles','folders','categories','transactions','activity_logs')
order by c.relname, con.conname;

select tablename, indexname, indexdef from pg_indexes
where schemaname = 'public'
  and tablename in ('profiles','folders','categories','transactions','activity_logs')
order by tablename, indexname;

select event_object_table, trigger_name, event_manipulation, action_timing
from information_schema.triggers
where trigger_schema = 'public'
  and event_object_table in ('profiles','folders','categories','transactions')
order by event_object_table, trigger_name, event_manipulation;

-- Four private helpers; only the verified-user predicate is client executable.
select p.proname, p.prosecdef as security_definer, p.proconfig as fixed_settings,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'private' and p.proname in (
  'is_verified_user','prepare_financial_row','log_financial_change','seed_default_categories'
)
order by p.proname;

select (statement_timestamp() at time zone 'Asia/Kolkata')::date as indian_today;

-- Live totals: run in an authenticated context, never as an unrestricted
-- client-supplied owner filter. No calculated totals are stored.
select coalesce(sum(amount) filter (where transaction_type = 'Income'), 0) as income_inr,
  coalesce(sum(amount) filter (where transaction_type = 'Expense'), 0) as expenses_inr,
  coalesce(sum(case when transaction_type = 'Income' then amount else -amount end), 0) as balance_inr
from public.transactions
where user_id = (select auth.uid()) and deleted_at is null;
