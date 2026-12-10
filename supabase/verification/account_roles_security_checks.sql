-- Run the WHOLE file as postgres in staging AFTER the roles migration.
-- Requires two verified non-anonymous Auth accounts. Changes always roll back.
begin;
do $$
declare ids uuid[];
begin
  select array_agg(id order by id) into ids from (
    select id from auth.users where email_confirmed_at is not null
      and not coalesce(is_anonymous, false) order by id limit 2
  ) u;
  if coalesce(array_length(ids, 1), 0) < 2 then
    raise exception 'Create two verified staging Auth accounts first';
  end if;
  perform set_config('roles.user_a', ids[1]::text, true);
  perform set_config('roles.user_b', ids[2]::text, true);
  perform private.set_account_role(ids[1], 'USER');
  perform private.set_account_role(ids[2], 'ADMIN');
  if exists (select 1 from auth.users u left join public.account_roles r on r.user_id = u.id where r.user_id is null) then
    raise exception 'An existing Auth account has no role';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.account_roles'::regclass) then
    raise exception 'Role RLS is disabled';
  end if;
  if has_any_column_privilege('authenticated', 'public.account_roles', 'INSERT')
    or has_any_column_privilege('authenticated', 'public.account_roles', 'UPDATE')
    or has_table_privilege('authenticated', 'public.account_roles', 'DELETE')
    or has_table_privilege('authenticated', 'public.account_roles', 'TRUNCATE')
    or has_any_column_privilege('service_role', 'public.account_roles', 'UPDATE')
    or has_function_privilege('authenticated', 'private.set_account_role(uuid,text)', 'EXECUTE')
    or has_function_privilege('anon', 'private.set_account_role(uuid,text)', 'EXECUTE')
    or has_function_privilege('service_role', 'private.set_account_role(uuid,text)', 'EXECUTE') then
    raise exception 'Untrusted role modification privilege exists';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('roles.user_a'), true);
-- Forging metadata or a JWT application-role field must not change the DB role.
select set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('roles.user_a'),
  'role', 'authenticated', 'is_anonymous', false, 'user_metadata', jsonb_build_object('role', 'ADMIN'))::text, true);
do $$
begin
  if (select count(*) from public.account_roles) <> 1
    or (select role from public.account_roles where user_id = auth.uid()) <> 'USER' then
    raise exception 'Owner SELECT or metadata isolation failed';
  end if;
  if exists (select 1 from public.account_roles where user_id = current_setting('roles.user_b')::uuid) then
    raise exception 'Cross-account role leaked';
  end if;
  begin
    update public.account_roles set role = 'ADMIN' where user_id = auth.uid();
    raise exception 'Self promotion succeeded';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.account_roles (user_id, role) values (gen_random_uuid(), 'ADMIN');
    raise exception 'Direct role insert succeeded';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.account_roles where user_id = auth.uid();
    raise exception 'Role delete succeeded';
  exception when insufficient_privilege then null; end;
  begin
    perform private.set_account_role(auth.uid(), 'ADMIN');
    raise exception 'Trusted function callable by client';
  exception when insufficient_privilege then null; end;
end;
$$;

-- Even an application ADMIN gets no role-edit privilege through the API.
select set_config('request.jwt.claim.sub', current_setting('roles.user_b'), true);
select set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('roles.user_b'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
do $$
begin
  if (select role from public.account_roles where user_id = auth.uid()) <> 'ADMIN' then
    raise exception 'Trusted promotion was not visible';
  end if;
  begin
    update public.account_roles set role = 'ADMIN' where user_id = current_setting('roles.user_a')::uuid;
    raise exception 'Application ADMIN modified another role';
  exception when insufficient_privilege then null; end;
end;
$$;

set local role anon;
do $$
begin
  begin
    perform role from public.account_roles;
    raise exception 'Anonymous role SELECT succeeded';
  exception when insufficient_privilege then null; end;
end;
$$;
reset role;

-- Trusted demotion is read from the database even while the old JWT remains.
select private.set_account_role(current_setting('roles.user_b')::uuid, 'USER');
set local role authenticated;
do $$
begin
  if (select role from public.account_roles where user_id = auth.uid()) <> 'USER' then
    raise exception 'Demotion did not take effect';
  end if;
  raise notice 'PASS: role defaults, own reads, grants, metadata isolation, promotion and demotion';
end;
$$;
reset role;
rollback;
