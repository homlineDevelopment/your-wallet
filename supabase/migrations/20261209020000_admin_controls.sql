-- FINAL MIGRATION. Apply manually as postgres; do not run automatically.
-- Requires the four existing migrations, including account_roles.
-- Run once in one transaction. Requires the existing account_roles migration.
begin;

alter table public.account_roles add column status text not null default 'ACTIVE'
  check (status in ('ACTIVE', 'SUSPENDED'));

-- No financial data is copied here. IDs are retained without Auth foreign keys
-- so account deletion cannot erase or rewrite administrative history.
create table public.admin_activity_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid,
  actor_source text not null check (actor_source in ('APP', 'SQL')),
  target_user_id uuid not null,
  action text not null check (action in ('ROLE_CHANGED', 'STATUS_CHANGED')),
  previous_value text not null,
  new_value text not null,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default statement_timestamp(),
  check ((action = 'ROLE_CHANGED' and previous_value in ('USER','ADMIN') and new_value in ('USER','ADMIN'))
    or (action = 'STATUS_CHANGED' and previous_value in ('ACTIVE','SUSPENDED') and new_value in ('ACTIVE','SUSPENDED'))),
  check (actor_source <> 'APP' or actor_user_id is not null)
);
create index admin_activity_log_date_idx on public.admin_activity_log (created_at desc, id desc);
alter table public.admin_activity_log enable row level security;
revoke all on table public.admin_activity_log from public, anon, authenticated, service_role;
-- No direct client policies/grants: read through the guarded function below.

-- All existing owner policies already call this predicate. Preserve email
-- verification and deny suspended owners even when their old JWT is valid.
create or replace function private.is_verified_user()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users u join public.account_roles r on r.user_id = u.id
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous, false) and r.status = 'ACTIVE'
  );
$$;
revoke all on function private.is_verified_user() from public, anon, authenticated, service_role;
grant execute on function private.is_verified_user() to authenticated;

create function private.is_active_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users u join public.account_roles r on r.user_id = u.id
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous, false) and r.role = 'ADMIN' and r.status = 'ACTIVE'
  );
$$;
revoke all on function private.is_active_admin() from public, anon, authenticated, service_role;

-- The new column must not inherit any client modification privilege.
revoke all on table public.account_roles from public, anon, authenticated, service_role;
grant select on table public.account_roles to authenticated;

-- A suspended caller may inspect only their own access state, so the app can
-- show a controlled denial rather than treating a hidden role row as USER.
create function public.current_account_access()
returns table (role text, status text)
language sql stable security definer set search_path = ''
as $$
  select r.role, r.status from public.account_roles r join auth.users u on u.id = r.user_id
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null
    and not coalesce(u.is_anonymous, false);
$$;
revoke all on function public.current_account_access() from public, anon, authenticated, service_role;
grant execute on function public.current_account_access() to authenticated;

-- Serialize control changes before row locks. This also prevents concurrent
-- trusted demotions from each seeing the other as the remaining administrator.
create function private.lock_account_controls()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(829031, 1);
  return null;
end;
$$;
revoke all on function private.lock_account_controls() from public, anon, authenticated, service_role;
create trigger account_controls_lock before update or delete on public.account_roles
  for each statement execute function private.lock_account_controls();

create function private.protect_last_active_admin()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare removing_admin boolean;
begin
  removing_admin := tg_op = 'DELETE';
  if tg_op = 'UPDATE' then removing_admin := new.role <> 'ADMIN' or new.status <> 'ACTIVE'; end if;
  if old.role = 'ADMIN' and old.status = 'ACTIVE' and removing_admin and not exists (
    select 1 from public.account_roles r join auth.users u on u.id = r.user_id
    where r.user_id <> old.user_id and r.role = 'ADMIN' and r.status = 'ACTIVE'
      and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false)
  ) then raise exception 'Cannot disable the last active administrator' using errcode = '42501'; end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.protect_last_active_admin() from public, anon, authenticated, service_role;
create trigger account_controls_last_admin before update or delete on public.account_roles
  for each row execute function private.protect_last_active_admin();

create function private.audit_account_control_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := case when current_setting('role', true) = 'authenticated' then auth.uid() else null end;
  source text := case when current_setting('role', true) = 'authenticated' then 'APP' else 'SQL' end;
  explanation text := coalesce(nullif(current_setting('ente.admin_reason', true), ''), 'Trusted SQL operation');
begin
  if new.role is distinct from old.role then
    insert into public.admin_activity_log (actor_user_id, actor_source, target_user_id, action, previous_value, new_value, reason)
    values (actor, source, new.user_id, 'ROLE_CHANGED', old.role, new.role, explanation);
  end if;
  if new.status is distinct from old.status then
    insert into public.admin_activity_log (actor_user_id, actor_source, target_user_id, action, previous_value, new_value, reason)
    values (actor, source, new.user_id, 'STATUS_CHANGED', old.status, new.status, explanation);
  end if;
  return new;
end;
$$;
revoke all on function private.audit_account_control_change() from public, anon, authenticated, service_role;
create trigger account_controls_audit after update of role, status on public.account_roles
  for each row execute function private.audit_account_control_change();

-- Preserve the existing private provisioning signature. Suspended accounts
-- must be reactivated by trusted SQL before they can be promoted.
create or replace function private.set_account_role(target_user_id uuid, new_role text)
returns void language plpgsql security invoker set search_path = ''
as $$
begin
  if new_role is null or new_role not in ('USER', 'ADMIN') then raise exception 'Role must be USER or ADMIN'; end if;
  if new_role = 'ADMIN' and not exists (
    select 1 from auth.users u join public.account_roles r on r.user_id = u.id
    where u.id = target_user_id and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous, false) and r.status = 'ACTIVE'
  ) then raise exception 'An admin must be an active, verified, non-anonymous Auth account'; end if;
  update public.account_roles set role = new_role where user_id = target_user_id;
  if not found then raise exception 'Account role not found'; end if;
end;
$$;
revoke all on function private.set_account_role(uuid, text) from public, anon, authenticated, service_role;
grant execute on function private.set_account_role(uuid, text) to postgres;

-- Fixed aggregate output only. There are no amount/balance/earnings fields,
-- account selectors, custom SQL, or per-account transaction aggregates.
create function public.admin_platform_overview()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  if not private.is_active_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  select jsonb_build_object(
    'total_registered_users', count(*),
    'active_users', count(*) filter (where r.status = 'ACTIVE'),
    'suspended_users', count(*) filter (where r.status = 'SUSPENDED'),
    'total_banks', (select count(*) from public.banks),
    'total_transactions', (select count(*) from public.transactions)
  ) into result from auth.users u join public.account_roles r on r.user_id = u.id
    where not coalesce(u.is_anonymous, false);
  return result;
end;
$$;

create function public.admin_registration_growth()
returns table (month date, registrations bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_active_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  return query
    with months as (
      select generate_series(
        date_trunc('month', statement_timestamp() at time zone 'Asia/Kolkata') - interval '11 months',
        date_trunc('month', statement_timestamp() at time zone 'Asia/Kolkata'), interval '1 month')::date as bucket
    )
    select m.bucket, count(u.id) from months m left join auth.users u
      on (u.created_at at time zone 'Asia/Kolkata') >= m.bucket
      and (u.created_at at time zone 'Asia/Kolkata') < m.bucket + interval '1 month'
      and not coalesce(u.is_anonymous, false)
    group by m.bucket order by m.bucket;
end;
$$;

-- Identity/account-management fields only. No financial joins or aggregates.
create function public.admin_list_users(p_search text default '', p_status text default null,
  p_role text default null, p_limit integer default 25, p_offset integer default 0)
returns table (user_id uuid, full_name text, username text, email text, role text,
  status text, registered_at timestamptz, email_verified boolean, total_count bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_active_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  if char_length(coalesce(p_search, '')) > 100 or p_limit is null or p_limit not between 1 and 100
    or p_offset is null or p_offset not between 0 and 100000
    or (p_status is not null and p_status not in ('ACTIVE','SUSPENDED'))
    or (p_role is not null and p_role not in ('USER','ADMIN')) then
    raise exception 'Invalid user search parameters' using errcode = '22023';
  end if;
  return query select u.id, p.full_name, p.username, u.email::text, r.role, r.status,
    u.created_at, u.email_confirmed_at is not null, count(*) over ()
    from auth.users u join public.account_roles r on r.user_id = u.id
    left join public.profiles p on p.user_id = u.id
    where not coalesce(u.is_anonymous, false)
      and (p_status is null or r.status = p_status) and (p_role is null or r.role = p_role)
      and (coalesce(btrim(p_search), '') = '' or position(lower(btrim(p_search)) in
        lower(coalesce(u.email, '') || ' ' || coalesce(p.full_name, '') || ' ' || coalesce(p.username, ''))) > 0)
    order by u.created_at desc, u.id limit p_limit offset p_offset;
end;
$$;

-- This is the only new application mutation. It cannot change roles, suspend
-- the caller or manage another ADMIN. No client-supplied actor identity.
create function public.admin_set_user_status(p_user_id uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare target public.account_roles%rowtype; previous_reason text;
begin
  if not private.is_active_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('ACTIVE','SUSPENDED')
    or p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then
    raise exception 'Valid status and reason required' using errcode = '22023';
  end if;
  if p_user_id = auth.uid() then raise exception 'Cannot change your own account status' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(829031, 1);
  select * into target from public.account_roles where user_id = p_user_id for update;
  if not found or target.role <> 'USER' then raise exception 'Only USER accounts can be managed here' using errcode = '42501'; end if;
  previous_reason := current_setting('ente.admin_reason', true);
  perform set_config('ente.admin_reason', btrim(p_reason), true);
  update public.account_roles set status = p_status where user_id = p_user_id and status <> p_status;
  perform set_config('ente.admin_reason', coalesce(previous_reason, ''), true);
end;
$$;

create function public.admin_activity_history(p_limit integer default 25, p_offset integer default 0)
returns setof public.admin_activity_log
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_active_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p_limit is null or p_limit not between 1 and 100 or p_offset is null or p_offset not between 0 and 100000 then
    raise exception 'Invalid history parameters' using errcode = '22023';
  end if;
  return query select * from public.admin_activity_log order by created_at desc, id desc limit p_limit offset p_offset;
end;
$$;

-- Definer functions may only run through a verified caller's user-scoped client;
-- every entry point checks the live database role and status itself.
revoke all on function public.admin_platform_overview(), public.admin_registration_growth(),
  public.admin_list_users(text,text,text,integer,integer), public.admin_set_user_status(uuid,text,text),
  public.admin_activity_history(integer,integer) from public, anon, authenticated, service_role;
grant execute on function public.admin_platform_overview(), public.admin_registration_growth(),
  public.admin_list_users(text,text,text,integer,integer), public.admin_set_user_status(uuid,text,text),
  public.admin_activity_history(integer,integer) to authenticated;

notify pgrst, 'reload schema';
commit;
