-- READ-ONLY checks after 20261208000000_banks_direct_transactions.sql.
-- SQL Editor uses a privileged role: these inspect structure, not RLS behaviour.
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and c.relname in ('profiles','banks','folders','categories','transactions','activity_logs')
order by c.relname;
-- Expected: six tables, all true.

select table_name, column_name, is_nullable, column_default, data_type
from information_schema.columns
where table_schema = 'public' and (
  (table_name = 'transactions' and column_name in ('bank_id','folder_id','category_id','payment_method','amount'))
  or (table_name = 'profiles' and column_name in ('age_at_reference','age_reference_date'))
  or (table_name = 'folders' and column_name = 'bank_id')
) order by table_name, column_name;
-- transactions.bank_id: NOT NULL; folder_id/category_id: nullable;
-- payment_method: default Other; amount: exact unscaled numeric (unchanged).

select tablename, policyname, cmd, qual, with_check from pg_policies
where schemaname = 'public'
  and tablename in ('profiles','banks','folders','categories','transactions','activity_logs')
order by tablename, cmd;
-- Expected: 16 policies (13 original + 3 banks), no DELETE policies.

select role_name,
  has_table_privilege(role_name, 'public.banks', 'SELECT') as bank_select,
  has_any_column_privilege(role_name, 'public.banks', 'INSERT') as bank_insert,
  has_any_column_privilege(role_name, 'public.banks', 'UPDATE') as bank_update,
  has_table_privilege(role_name, 'public.banks', 'DELETE') as bank_delete,
  has_any_column_privilege(role_name, 'public.activity_logs', 'INSERT') as log_insert
from (values ('anon'),('authenticated')) r(role_name);
-- anon: all false; authenticated: first three true, last two false.

select has_column_privilege('authenticated','public.profiles','age_reference_date','UPDATE') as can_spoof_age_date,
  has_column_privilege('authenticated','public.transactions','bank_id','UPDATE') as can_reassign_bank,
  has_column_privilege('authenticated','public.transactions','user_id','UPDATE') as can_reassign_owner;
-- Expected: all false.

select c.relname as table_name, t.tgname as trigger_name, t.tgenabled
from pg_trigger t join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and not t.tgisinternal
  and c.relname in ('profiles','banks','folders','categories','transactions')
order by c.relname, t.tgname;
-- All application triggers should be O (enabled), including the four paused
-- ONLY inside the completed migration transaction. Nothing stays disabled.

select conname, pg_get_constraintdef(oid) as definition
from pg_constraint where conrelid in ('public.transactions'::regclass,
  'public.folders'::regclass, 'public.banks'::regclass, 'public.profiles'::regclass)
order by conrelid::regclass::text, conname;

select count(*) as transactions_without_owned_bank
from public.transactions t left join public.banks b
  on b.user_id = t.user_id and b.id = t.bank_id where b.id is null;
select count(*) as folders_without_owned_bank
from public.folders f left join public.banks b
  on b.user_id = f.user_id and b.id = f.bank_id where b.id is null;
select count(*) as transactions_with_wrong_bank_folder
from public.transactions t join public.folders f on f.id = t.folder_id
where t.user_id <> f.user_id or t.bank_id <> f.bank_id;
-- Expected: zero for all three.

-- Dynamic summary pattern for later application code, in a signed-in context.
-- It intentionally returns no rows in SQL Editor with no auth.uid().
select bank_id,
  coalesce(sum(amount) filter (where transaction_type = 'Income'),0) as total_recorded_earnings,
  coalesce(sum(case when transaction_type = 'Income' then amount else -amount end),0) as available_balance,
  coalesce(sum(amount) filter (where transaction_type = 'Income'
    and transaction_date >= date_trunc('month', statement_timestamp() at time zone 'Asia/Kolkata')::date),0) as monthly_income,
  coalesce(sum(amount) filter (where transaction_type = 'Expense'
    and transaction_date >= date_trunc('month', statement_timestamp() at time zone 'Asia/Kolkata')::date),0) as monthly_expenses
from public.transactions
where user_id = (select auth.uid()) and deleted_at is null
  and transaction_date <= (statement_timestamp() at time zone 'Asia/Kolkata')::date
group by bank_id;
