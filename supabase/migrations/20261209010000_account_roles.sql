-- Apply once as postgres AFTER the existing migrations. No financial table or
-- existing RLS policy is changed. Never derive authorization from Auth metadata.
begin;

-- Serialize Auth inserts with the backfill/trigger installation so no signup
-- can fall between them without receiving a USER row.
lock table auth.users in share row exclusive mode;

create table public.account_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'USER' check (role in ('USER', 'ADMIN'))
);
alter table public.account_roles enable row level security;

-- Supabase default privileges may grant ALL to API roles on new tables.
-- Reset them explicitly, including service_role: role changes use trusted SQL.
revoke all on table public.account_roles from public, anon, authenticated, service_role;
grant select on table public.account_roles to authenticated;
create policy account_roles_select_own on public.account_roles
  for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_verified_user()));

insert into public.account_roles (user_id, role)
select id, 'USER' from auth.users;

create function private.initialize_account_role()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.account_roles (user_id, role) values (new.id, 'USER');
  return new;
end;
$$;
revoke all on function private.initialize_account_role() from public, anon, authenticated, service_role;
create trigger initialize_account_role
  after insert on auth.users
  for each row execute function private.initialize_account_role();

-- Trusted administrative operation, executable only as postgres in SQL Editor.
-- SECURITY INVOKER is intentional: never turn this into a public elevation RPC.
create function private.set_account_role(target_user_id uuid, new_role text)
returns void language plpgsql security invoker
set search_path = ''
as $$
begin
  if new_role is null or new_role not in ('USER', 'ADMIN') then
    raise exception 'Role must be USER or ADMIN';
  end if;
  if new_role = 'ADMIN' and not exists (
    select 1 from auth.users where id = target_user_id
      and email_confirmed_at is not null and not coalesce(is_anonymous, false)
  ) then
    raise exception 'An admin must be an existing verified, non-anonymous Auth account';
  end if;
  update public.account_roles set role = new_role where user_id = target_user_id;
  if not found then raise exception 'Account role not found'; end if;
end;
$$;
revoke all on function private.set_account_role(uuid, text) from public, anon, authenticated, service_role;
grant execute on function private.set_account_role(uuid, text) to postgres;

commit;
