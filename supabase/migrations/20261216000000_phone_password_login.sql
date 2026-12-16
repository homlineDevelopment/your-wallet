-- Review and apply manually ONCE. Does not change existing accounts/passwords.
-- Phone is an alternate login identifier, NOT proof of phone ownership, SMS
-- authentication, or a password-recovery channel. Requires the existing schema.
begin;
set local lock_timeout='5s';

create table private.phone_login_identifiers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  phone text not null unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp()
);
alter table private.phone_login_identifiers enable row level security;
revoke all on private.phone_login_identifiers from public,anon,authenticated,service_role;

-- Capture only at account creation. Later changes to editable Auth metadata
-- cannot change or steal a phone login. The unique index settles signup races.
create function private.initialize_phone_login() returns trigger
language plpgsql security definer set search_path='' as $$
declare number text:=nullif(new.raw_user_meta_data->>'phone','');
begin
  if number is not null then
    if number !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Invalid phone format' using errcode='23514'; end if;
    insert into private.phone_login_identifiers(user_id,phone) values(new.id,number);
  end if;
  return new;
end $$;
revoke all on function private.initialize_phone_login() from public,anon,authenticated,service_role;
create trigger initialize_phone_login after insert on auth.users
  for each row execute function private.initialize_phone_login();

-- Exactly one server-only indexed lookup, joining the current canonical email.
-- No client may enumerate mappings. Authorization still happens on the protected
-- dashboard; this function never grants access to any financial records.
create function public.resolve_phone_login(p_phone text) returns text
language sql stable security definer set search_path='' as $$
  select u.email::text from private.phone_login_identifiers p
    join auth.users u on u.id=p.user_id
    where p.phone=p_phone and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false);
$$;
revoke all on function public.resolve_phone_login(text) from public,anon,authenticated,service_role;
grant execute on function public.resolve_phone_login(text) to service_role;

-- Existing users can bind/change only their own login alias through their valid
-- session. Password recovery stays on email. No owner argument is accepted.
create function public.my_phone_login() returns text
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.is_verified_user() then raise exception 'Active verified account required' using errcode='42501'; end if;
  return (select phone from private.phone_login_identifiers where user_id=auth.uid());
end $$;
create function public.set_my_phone_login(p_phone text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not private.is_verified_user() then raise exception 'Active verified account required' using errcode='42501'; end if;
  if p_phone is null or p_phone !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Invalid phone format' using errcode='23514'; end if;
  insert into private.phone_login_identifiers(user_id,phone) values(auth.uid(),p_phone)
    on conflict(user_id) do update set phone=excluded.phone,updated_at=clock_timestamp();
end $$;
revoke all on function public.my_phone_login(), public.set_my_phone_login(text) from public,anon,authenticated,service_role;
grant execute on function public.my_phone_login(), public.set_my_phone_login(text) to authenticated;

notify pgrst,'reload schema';
commit;
