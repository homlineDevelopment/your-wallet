-- OPTIONAL rollback-only security checks AFTER the banks migration.
-- Run as one complete SQL Editor query in STAGING, with two verified test
-- Auth accounts already present. Never expose SET ROLE/JWT settings via the app.
begin;
set local statement_timeout = '60s';

do $$
declare
  users uuid[];
  owner uuid;
begin
  select array_agg(u.id order by u.id) into users from (
    select id from auth.users where email_confirmed_at is not null
      and not coalesce(is_anonymous,false) order by id limit 2
  ) u;
  if coalesce(array_length(users,1),0) < 2 then
    raise exception 'Create two verified Auth test accounts before running these checks.';
  end if;
  perform set_config('banks_test.user_a',users[1]::text,true);
  perform set_config('banks_test.user_b',users[2]::text,true);
  perform set_config('banks_test.bank_a',gen_random_uuid()::text,true);
  perform set_config('banks_test.bank_b',gen_random_uuid()::text,true);
  perform set_config('banks_test.other_bank',gen_random_uuid()::text,true);
  perform set_config('banks_test.other_folder',gen_random_uuid()::text,true);
  perform set_config('banks_test.category_b',gen_random_uuid()::text,true);
  foreach owner in array users loop
    insert into public.profiles (user_id,full_name,username)
      values (owner,'Rollback test profile','test_' || left(replace(owner::text,'-',''),20))
      on conflict (user_id) do nothing;
  end loop;
  insert into public.banks (id,user_id,name) values (
    current_setting('banks_test.bank_b')::uuid,users[2],'Check ' || current_setting('banks_test.bank_a')
  );
  insert into public.categories (id,user_id,name) values (
    current_setting('banks_test.category_b')::uuid,users[2],'Check ' || current_setting('banks_test.category_b')
  );
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('banks_test.user_a'),true);
select set_config('request.jwt.claims',jsonb_build_object(
  'sub',current_setting('banks_test.user_a'),'role','authenticated','is_anonymous',false
)::text,true);

do $$
declare
  ua uuid := current_setting('banks_test.user_a')::uuid;
  ub uuid := current_setting('banks_test.user_b')::uuid;
  ba uuid := current_setting('banks_test.bank_a')::uuid;
  bb uuid := current_setting('banks_test.bank_b')::uuid;
  other_bank uuid := current_setting('banks_test.other_bank')::uuid;
  other_folder uuid := current_setting('banks_test.other_folder')::uuid;
  cb uuid := current_setting('banks_test.category_b')::uuid;
  tx uuid := gen_random_uuid();
  bad_amount numeric;
  affected integer;
begin
  if auth.uid() is distinct from ua or not private.is_verified_user() then
    raise exception 'Verified test authentication context is missing.';
  end if;
  insert into public.banks (id,name) values (ba,'Check ' || ba::text);
  insert into public.banks (id,name) values (other_bank,'Check ' || other_bank::text);
  insert into public.folders (id,bank_id,name,folder_type)
    values (other_folder,other_bank,'Check ' || other_folder::text,'Custom');
  -- The same name is valid for different owners, but not twice for one owner.
  begin
    insert into public.banks (name) values ('CHECK ' || ba::text);
    raise exception 'Case-insensitive duplicate bank name was accepted.';
  exception when unique_violation then null; end;
  if exists (select 1 from public.banks where user_id = ub) then
    raise exception 'Another owner bank was visible.';
  end if;
  update public.banks set name = 'Must not change' where id = bb;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Another owner bank was updated.'; end if;
  begin
    insert into public.banks (user_id,name) values (ub,'Spoof ' || ba::text);
    raise exception 'Spoofed bank owner was accepted.';
  exception when insufficient_privilege then null; end;

  -- No folders, categories or payment method required for a direct bank entry.
  insert into public.transactions (transaction_id,bank_id,activity,amount,transaction_type)
    values (tx,ba,'Direct bank entry',12.34,'Income');
  if not exists (select 1 from public.transactions where transaction_id = tx
    and folder_id is null and category_id is null and payment_method = 'Other') then
    raise exception 'Direct entry defaults/optional references failed.';
  end if;
  begin
    insert into public.transactions (transaction_id,bank_id,activity,amount,transaction_type)
      values (tx,ba,'Retry same ID',12.34,'Income');
    raise exception 'Duplicate submission ID was accepted.';
  exception when unique_violation then null; end;
  begin
    insert into public.transactions (transaction_id,bank_id,activity,amount,transaction_type)
      values (gen_random_uuid(),bb,'Wrong owner bank',1,'Income');
    raise exception 'Cross-user bank reference was accepted.';
  exception when foreign_key_violation then null; end;
  begin
    update public.transactions set folder_id = other_folder where transaction_id = tx;
    raise exception 'Folder from another bank of the same owner was accepted.';
  exception when foreign_key_violation then null; end;
  begin
    update public.transactions set category_id = cb where transaction_id = tx;
    raise exception 'Another owner category was accepted.';
  exception when foreign_key_violation then null; end;
  begin
    update public.transactions set bank_id = other_bank where transaction_id = tx;
    raise exception 'Silent bank reassignment was accepted.';
  exception when insufficient_privilege then null; end;
  foreach bad_amount in array array[0::numeric,-1::numeric,1.001::numeric,
    'NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric,10000000000000000::numeric] loop
    begin
      update public.transactions set amount = bad_amount where transaction_id = tx;
      raise exception 'Invalid amount was accepted: %',bad_amount;
    exception when check_violation then null; end;
  end loop;
  begin
    update public.transactions set transaction_date =
      (statement_timestamp() at time zone 'Asia/Kolkata')::date + 1 where transaction_id = tx;
    raise exception 'Future transaction date was accepted.';
  exception when check_violation then null; end;
  update public.transactions set amount = 20.50,
    transaction_date = (statement_timestamp() at time zone 'Asia/Kolkata')::date - 1
    where transaction_id = tx;

  update public.banks set archived_at = statement_timestamp() where id = ba;
  begin
    insert into public.transactions (transaction_id,bank_id,activity,amount,transaction_type)
      values (gen_random_uuid(),ba,'Archived bank',1,'Expense');
    raise exception 'Archived bank accepted a new transaction.';
  exception when foreign_key_violation then null; end;
  update public.transactions set deleted_at = statement_timestamp() where transaction_id = tx;
  if exists (select 1 from public.transactions where transaction_id = tx and deleted_at is null) then
    raise exception 'Soft deletion failed.';
  end if;
  begin
    update public.transactions set deleted_at = null where transaction_id = tx;
    raise exception 'Transaction was restored into an archived bank.';
  exception when foreign_key_violation then null; end;
  begin
    update public.transactions set amount = 21 where transaction_id = tx;
    raise exception 'Deleted transaction was edited without restoration.';
  exception when check_violation then null; end;
  update public.banks set archived_at = null where id = ba;
  update public.transactions set deleted_at = null where transaction_id = tx;

  update public.profiles set age_at_reference = 25 where user_id = ua;
  if not exists (select 1 from public.profiles where user_id = ua and age_at_reference = 25
    and age_reference_date = (statement_timestamp() at time zone 'Asia/Kolkata')::date) then
    raise exception 'Owner age reference was not server-stamped.';
  end if;
  begin
    update public.profiles set age_reference_date = '2000-01-01' where user_id = ua;
    raise exception 'Client was allowed to spoof the age reference date.';
  exception when insufficient_privilege then null; end;
  begin
    update public.profiles set age_at_reference = 121 where user_id = ua;
    raise exception 'Out-of-range age was accepted.';
  exception when check_violation then null; end;
  update public.profiles set age_at_reference = null where user_id = ua;
  if exists (select 1 from public.profiles where user_id = ua and age_reference_date is not null) then
    raise exception 'Clearing age did not clear its reference date.';
  end if;
  if not exists (select 1 from public.activity_logs where entity_type = 'banks' and entity_id = ba and action = 'create')
    or not exists (select 1 from public.activity_logs where entity_id = ba and action = 'archive')
    or not exists (select 1 from public.activity_logs where entity_id = tx and action = 'delete')
    or not exists (select 1 from public.activity_logs where entity_id = tx and action = 'restore') then
    raise exception 'Required audit actions are missing.';
  end if;
  begin
    insert into public.activity_logs (user_id,action,entity_type,entity_id,description)
      values (ua,'create','banks',ba,'Forged');
    raise exception 'Client was allowed to forge a log.';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.banks where id = ba;
    raise exception 'Client was allowed to hard-delete a bank.';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.transactions where transaction_id = tx;
    raise exception 'Client was allowed to hard-delete a transaction.';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: direct bank entries, isolation, precision, dates, idempotency, archive/restore, age and audit protection.';
end;
$$;

select set_config('request.jwt.claim.sub',current_setting('banks_test.user_b'),true);
select set_config('request.jwt.claims',jsonb_build_object(
  'sub',current_setting('banks_test.user_b'),'role','authenticated'
)::text,true);
do $$
begin
  if exists (select 1 from public.transactions where user_id = current_setting('banks_test.user_a')::uuid)
    or exists (select 1 from public.banks where id = current_setting('banks_test.bank_a')::uuid) then
    raise exception 'Reverse user isolation failed.';
  end if;
  raise notice 'PASS: reverse owner isolation.';
end;
$$;
reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$
begin
  begin
    perform 1 from public.banks;
    raise exception 'Anonymous caller can read banks.';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: anonymous access denied.';
end;
$$;
reset role;
rollback;
-- No fixtures, profile changes or logs survive. If a check aborts execution,
-- run ROLLBACK separately in the same SQL Editor session.
