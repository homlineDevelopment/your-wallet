-- OPTIONAL rollback-only security smoke checks. Run the WHOLE file in staging
-- SQL Editor AFTER the migration. Requires TWO existing verified Auth users.
-- Uses existing identities; all fixture rows and profile/category seeds roll back.
-- SQL Editor's normal postgres role bypasses RLS, so tests explicitly SET ROLE.
begin;

do $$
declare
  users uuid[];
  owner uuid;
begin
  select array_agg(u.id order by u.id) into users from (
    select id from auth.users where email_confirmed_at is not null
      and not coalesce(is_anonymous, false) order by id limit 2
  ) u;
  if coalesce(array_length(users, 1), 0) < 2 then
    raise exception 'Create two verified test accounts through Supabase Auth first; then rerun this file.';
  end if;
  perform set_config('phase1.user_a', users[1]::text, true);
  perform set_config('phase1.user_b', users[2]::text, true);
  perform set_config('phase1.folder_a', gen_random_uuid()::text, true);
  perform set_config('phase1.folder_b', gen_random_uuid()::text, true);
  perform set_config('phase1.category_a', gen_random_uuid()::text, true);
  perform set_config('phase1.category_b', gen_random_uuid()::text, true);
  perform set_config('phase1.transaction', gen_random_uuid()::text, true);
  foreach owner in array users loop
    insert into public.profiles (user_id, full_name, username)
      values (owner, 'Rollback test profile', 'test_' || left(replace(owner::text, '-', ''), 20))
      on conflict (user_id) do nothing;
  end loop;
  perform set_config('phase1.username_b', (select username from public.profiles where user_id = users[2]), true);
  insert into public.folders (id, user_id, name, folder_type)
    values (current_setting('phase1.folder_b')::uuid, users[2],
      'Test ' || current_setting('phase1.folder_b'), 'Personal');
  insert into public.categories (id, user_id, name)
    values (current_setting('phase1.category_b')::uuid, users[2],
      'Test ' || current_setting('phase1.category_b'));
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('phase1.user_a'), true);
select set_config('request.jwt.claims', jsonb_build_object(
  'sub', current_setting('phase1.user_a'), 'role', 'authenticated', 'is_anonymous', false
)::text, true);

do $$
declare
  ua uuid := current_setting('phase1.user_a')::uuid;
  ub uuid := current_setting('phase1.user_b')::uuid;
  fa uuid := current_setting('phase1.folder_a')::uuid;
  fb uuid := current_setting('phase1.folder_b')::uuid;
  ca uuid := current_setting('phase1.category_a')::uuid;
  cb uuid := current_setting('phase1.category_b')::uuid;
  tx uuid := current_setting('phase1.transaction')::uuid;
  invalid_amount numeric;
  affected integer;
  log_count bigint;
begin
  if auth.uid() is distinct from ua or not private.is_verified_user() then
    raise exception 'Test authentication context is not configured correctly.';
  end if;

  insert into public.folders (id, name, folder_type)
    values (fa, 'Test ' || fa::text, 'Personal');
  insert into public.categories (id, name) values (ca, 'Test ' || ca::text);
  if not exists (select 1 from public.folders where id = fa) then
    raise exception 'Owner cannot read their folder.';
  end if;
  if exists (select 1 from public.folders where user_id = ub)
    or exists (select 1 from public.categories where user_id = ub)
    or exists (select 1 from public.profiles where user_id = ub)
    or exists (select 1 from public.transactions where user_id = ub)
    or exists (select 1 from public.activity_logs where user_id = ub)
  then raise exception 'Cross-user SELECT leaked records.'; end if;

  update public.folders set description = 'Must not change' where id = fb;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Cross-user UPDATE was allowed.'; end if;

  begin
    insert into public.folders (user_id, name, folder_type)
      values (ub, 'Spoof ' || fa::text, 'Personal');
    raise exception 'Spoofed owner INSERT was allowed.';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.folders set user_id = ub where id = fa;
    raise exception 'Owner reassignment was allowed.';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.folders (name, folder_type)
      values ('TEST ' || fa::text, 'Personal');
    raise exception 'Duplicate case-insensitive folder name was allowed.';
  exception when unique_violation then null;
  end;
  begin
    insert into public.categories (name) values ('TEST ' || ca::text);
    raise exception 'Duplicate case-insensitive category name was allowed.';
  exception when unique_violation then null;
  end;
  begin
    update public.profiles set username = current_setting('phase1.username_b') where user_id = ua;
    raise exception 'Duplicate username was allowed.';
  exception when unique_violation then null;
  end;
  begin
    update public.profiles set username = (
      select username from public.profiles where user_id = ua
    ) || '@' where user_id = ua;
    raise exception 'Invalid username was allowed.';
  exception when check_violation then null;
  end;

  insert into public.transactions
    (transaction_id, folder_id, category_id, activity, amount, transaction_type, payment_method)
    values (tx, fa, ca, 'Security test', 10.25, 'Expense', 'UPI');
  if not exists (
    select 1 from public.transactions where transaction_id = tx
      and transaction_date = (statement_timestamp() at time zone 'Asia/Kolkata')::date
  ) then raise exception 'Indian-date default failed.'; end if;

  begin
    insert into public.transactions
      (transaction_id, folder_id, category_id, activity, amount, transaction_type, payment_method)
      values (tx, fa, ca, 'Security test', 10.25, 'Expense', 'UPI');
    raise exception 'Duplicate submission ID was allowed.';
  exception when unique_violation then null;
  end;
  foreach invalid_amount in array array[
    0::numeric, -1::numeric, 1.001::numeric, 'NaN'::numeric,
    'Infinity'::numeric, '-Infinity'::numeric, 10000000000000000::numeric
  ] loop
    begin
      insert into public.transactions
        (transaction_id, folder_id, category_id, activity, amount, transaction_type, payment_method)
        values (gen_random_uuid(), fa, ca, 'Invalid amount', invalid_amount, 'Expense', 'Cash');
      raise exception 'Invalid amount was accepted: %', invalid_amount;
    exception when check_violation then null;
    end;
  end loop;
  begin
    update public.transactions set transaction_date =
      (statement_timestamp() at time zone 'Asia/Kolkata')::date + 1
      where transaction_id = tx;
    raise exception 'Future date was allowed.';
  exception when check_violation then null;
  end;
  begin
    update public.transactions set transaction_date = 'infinity'::date where transaction_id = tx;
    raise exception 'Infinite date was allowed.';
  exception when check_violation then null;
  end;
  -- Past dates must work.
  update public.transactions set transaction_date =
    (statement_timestamp() at time zone 'Asia/Kolkata')::date - 1 where transaction_id = tx;

  begin
    update public.transactions set folder_id = fb where transaction_id = tx;
    raise exception 'Cross-user folder reference was allowed.';
  exception when foreign_key_violation then null;
  end;
  begin
    update public.transactions set category_id = cb where transaction_id = tx;
    raise exception 'Cross-user category reference was allowed.';
  exception when foreign_key_violation then null;
  end;

  update public.folders set archived_at = statement_timestamp() where id = fa;
  begin
    insert into public.transactions
      (transaction_id, folder_id, category_id, activity, amount, transaction_type, payment_method)
      values (gen_random_uuid(), fa, ca, 'Archived folder', 1, 'Expense', 'Cash');
    raise exception 'Archived folder accepted a new transaction.';
  exception when foreign_key_violation then null;
  end;
  update public.transactions set deleted_at = statement_timestamp() where transaction_id = tx;
  if exists (select 1 from public.transactions where transaction_id = tx and deleted_at is null) then
    raise exception 'Soft deletion did not remove the active record.';
  end if;
  begin
    update public.transactions set deleted_at = null where transaction_id = tx;
    raise exception 'Restoration into an archived folder was allowed.';
  exception when foreign_key_violation then null;
  end;
  update public.folders set archived_at = null where id = fa;
  update public.transactions set deleted_at = null where transaction_id = tx;
  update public.categories set archived_at = statement_timestamp() where id = ca;
  begin
    insert into public.transactions
      (transaction_id, folder_id, category_id, activity, amount, transaction_type, payment_method)
      values (gen_random_uuid(), fa, ca, 'Archived category', 1, 'Expense', 'Cash');
    raise exception 'Archived category accepted a new transaction.';
  exception when foreign_key_violation then null;
  end;
  update public.categories set archived_at = null where id = ca;

  if not exists (select 1 from public.activity_logs where entity_id = tx and action = 'create')
    or not exists (select 1 from public.activity_logs where entity_id = tx and action = 'update')
    or not exists (select 1 from public.activity_logs where entity_id = tx and action = 'delete')
    or not exists (select 1 from public.activity_logs where entity_id = tx and action = 'restore')
  then raise exception 'Automatic transaction audit actions are missing.'; end if;
  select count(*) into log_count from public.activity_logs where entity_id = tx;
  update public.transactions set activity = activity where transaction_id = tx;
  if log_count <> (select count(*) from public.activity_logs where entity_id = tx) then
    raise exception 'No-op update created a misleading audit entry.';
  end if;

  begin
    insert into public.activity_logs (user_id, action, entity_type, entity_id, description)
      values (ua, 'create', 'transactions', tx, 'Forged');
    raise exception 'Client forged an activity log.';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.activity_logs set description = 'Tampered' where entity_id = tx;
    raise exception 'Client changed activity logs.';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.activity_logs where entity_id = tx;
    raise exception 'Client deleted activity logs.';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.transactions where transaction_id = tx;
    raise exception 'Client hard-deleted a financial record.';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS: owner access, isolation, precision, dates, references, idempotency, archives and audit protection.';
end;
$$;

-- Check the opposite owner, not just one direction of isolation.
select set_config('request.jwt.claim.sub', current_setting('phase1.user_b'), true);
select set_config('request.jwt.claims', jsonb_build_object(
  'sub', current_setting('phase1.user_b'), 'role', 'authenticated'
)::text, true);
do $$
begin
  if exists (select 1 from public.transactions where transaction_id = current_setting('phase1.transaction')::uuid)
    or exists (select 1 from public.activity_logs where user_id = current_setting('phase1.user_a')::uuid)
  then raise exception 'User B can read User A data.'; end if;
  raise notice 'PASS: reverse user isolation.';
end;
$$;

reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  begin
    perform 1 from public.transactions;
    raise exception 'Anonymous caller can read financial records.';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS: anonymous financial access denied.';
end;
$$;
reset role;
rollback;
-- Expected: PASS notices and ROLLBACK. No fixture data survives.
-- If execution stops on an error before the final line, run ROLLBACK separately.
