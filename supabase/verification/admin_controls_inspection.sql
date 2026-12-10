-- READ ONLY. Run as postgres after the finalized admin controls migration.
-- This inspects structure; SQL Editor itself is not a signed-in application user.
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('account_roles','admin_activity_log');
-- Expected: both true.

select column_name, column_default, is_nullable from information_schema.columns
where table_schema = 'public' and table_name = 'account_roles'
order by ordinal_position;
-- status must be NOT NULL with default ACTIVE. role remains NOT NULL, default USER.

select r.role_name,
  has_any_column_privilege(r.role_name, 'public.account_roles', 'INSERT') as role_insert,
  has_any_column_privilege(r.role_name, 'public.account_roles', 'UPDATE') as role_update,
  has_table_privilege(r.role_name, 'public.account_roles', 'DELETE') as role_delete,
  has_table_privilege(r.role_name, 'public.admin_activity_log', 'SELECT') as direct_audit_read,
  has_any_column_privilege(r.role_name, 'public.admin_activity_log', 'INSERT') as direct_audit_write
from (values ('anon'),('authenticated'),('service_role')) r(role_name);
-- Expected: all false, including for service_role.

select has_function_privilege('anon','public.admin_platform_overview()','EXECUTE') as anon_stats,
  has_function_privilege('authenticated','public.admin_platform_overview()','EXECUTE') as authenticated_stats,
  has_function_privilege('authenticated','private.set_account_role(uuid,text)','EXECUTE') as public_role_assignment;
-- Expected: false, true, false. Runtime ADMIN + ACTIVE checks still apply to stats.

select tgname, tgenabled from pg_trigger
where tgrelid = 'public.account_roles'::regclass and not tgisinternal order by tgname;
-- account_controls_lock, account_controls_last_admin, account_controls_audit: all O.

select count(*) as auth_accounts_without_control_row from auth.users u
left join public.account_roles r on r.user_id = u.id where r.user_id is null;
-- Expected 0.
select r.role, r.status, count(*) from public.account_roles r group by r.role, r.status;

select count(*) as active_verified_admins from public.account_roles r join auth.users u on u.id = r.user_id
where r.role = 'ADMIN' and r.status = 'ACTIVE' and u.email_confirmed_at is not null
  and not coalesce(u.is_anonymous, false);
-- Expected >= 1 after private first-admin provisioning.
