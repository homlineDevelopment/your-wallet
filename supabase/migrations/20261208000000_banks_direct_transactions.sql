-- Ente Bank: incremental upgrade from 20261207000000_phase_1_core.sql.
-- Apply ONCE, as one complete SQL Editor query. Does not touch Auth/SMTP.
-- Existing folders become same-named banks; their original rows/IDs remain.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';

do $preflight$
declare
  table_name text;
begin
  foreach table_name in array array['profiles','folders','categories','transactions','activity_logs'] loop
    if to_regclass('public.' || table_name) is null then
      raise exception 'Missing public.%. Apply/verify the original Phase 1 migration first.', table_name;
    end if;
    if not (select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.' || table_name)) then
      raise exception 'RLS is not enabled on public.%. Resolve schema drift before upgrading.', table_name;
    end if;
  end loop;
  if to_regclass('public.banks') is not null then
    raise exception 'public.banks already exists. Do not rerun this migration; inspect migration history/schema first.';
  end if;
  if to_regprocedure('private.is_verified_user()') is null
    or to_regprocedure('private.prepare_financial_row()') is null
    or to_regprocedure('private.log_financial_change()') is null then
    raise exception 'Expected Phase 1 helper functions are missing. Verify the original schema.';
  end if;
  if not exists (
    select 1 from pg_attribute where attrelid = 'public.transactions'::regclass
      and attname = 'amount' and atttypid = 'numeric'::regtype and atttypmod = -1 and not attisdropped
  ) then
    raise exception 'Expected unscaled numeric amount column is missing. Review precision validation before upgrading.';
  end if;
end;
$preflight$;

-- Block concurrent financial writes while legacy relationships are backfilled.
-- DDL takes stronger locks as needed. RLS and all Auth triggers stay enabled.
lock table public.profiles, public.folders, public.categories,
  public.transactions, public.activity_logs in share row exclusive mode;

create table public.banks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references public.profiles (user_id) on delete restrict,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  archived_at timestamptz,
  constraint banks_owner_id_key unique (user_id, id)
);
alter table public.banks enable row level security;
create unique index banks_owner_name_key on public.banks (user_id, lower(name));

alter table public.profiles
  add column age_at_reference smallint,
  add column age_reference_date date,
  add constraint profiles_age_reference_check check (
    (age_at_reference is null and age_reference_date is null)
    or (age_at_reference is not null and age_reference_date is not null
      and age_at_reference between 0 and 120 and isfinite(age_reference_date))
  );

alter table public.folders add column bank_id uuid;
alter table public.transactions add column bank_id uuid;

-- Pause ONLY four application maintenance triggers under the locks above.
-- This preserves legacy updated_at values and avoids fake user-edit log events.
-- FK/CHECK constraints, RLS, verified-user checks and Auth remain untouched.
-- ENABLE occurs below before commit; any error rolls the entire transaction back.
alter table public.folders disable trigger folders_prepare;
alter table public.folders disable trigger folders_audit;
alter table public.transactions disable trigger transactions_prepare;
alter table public.transactions disable trigger transactions_audit;

-- IDs can be shared across different tables. Reusing each folder ID here gives
-- a deterministic, lossless mapping without another table or guessed grouping.
insert into public.banks (id, user_id, name, created_at, updated_at, archived_at)
select id, user_id, name, created_at, updated_at, archived_at from public.folders;
update public.folders set bank_id = id;
update public.transactions set bank_id = folder_id;

alter table public.folders
  alter column bank_id set not null,
  add constraint folders_bank_owner_fkey foreign key (user_id, bank_id)
    references public.banks (user_id, id) on delete restrict,
  add constraint folders_bank_owner_id_key unique (user_id, bank_id, id);

alter table public.transactions
  alter column bank_id set not null,
  alter column folder_id drop not null,
  alter column category_id drop not null,
  alter column payment_method set default 'Other',
  add constraint transactions_bank_owner_fkey foreign key (user_id, bank_id)
    references public.banks (user_id, id) on delete restrict,
  drop constraint transactions_folder_owner_fkey,
  add constraint transactions_folder_bank_owner_fkey foreign key (user_id, bank_id, folder_id)
    references public.folders (user_id, bank_id, id) on delete restrict;
-- MATCH SIMPLE (the default) skips the optional folder FK when folder_id is
-- NULL. The separate non-null bank FK ALWAYS checks bank ownership.

create index transactions_owner_bank_history_idx on public.transactions
  (user_id, bank_id, transaction_date desc, created_at desc, transaction_id desc);

-- Keep every old activity row; simply permit the new bank entity type too.
alter table public.activity_logs drop constraint activity_logs_entity_type_check;
alter table public.activity_logs add constraint activity_logs_entity_type_check
  check (entity_type in ('profiles','banks','folders','categories','transactions'));

-- Same validation/timestamps as the original helper, extended for direct banks.
create or replace function private.prepare_financial_row()
returns trigger
language plpgsql security invoker
set search_path = ''
as $$
declare
  check_parents boolean := false;
begin
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id
      or new.created_at is distinct from old.created_at
      or (to_jsonb(new)->>'id') is distinct from (to_jsonb(old)->>'id')
      or (to_jsonb(new)->>'transaction_id') is distinct from (to_jsonb(old)->>'transaction_id')
      or (to_jsonb(new)->>'bank_id') is distinct from (to_jsonb(old)->>'bank_id')
    then
      raise exception 'Ownership, identifiers, bank association and creation time are immutable.'
        using errcode = '23514';
    end if;
  else
    new.created_at := statement_timestamp();
  end if;
  new.updated_at := statement_timestamp();

  if tg_table_name = 'profiles' then
    new.username := lower(btrim(new.username));
    new.full_name := btrim(new.full_name);
  elsif tg_table_name in ('banks','folders','categories') then
    new.name := btrim(new.name);
    if tg_op = 'UPDATE' then
      if new.archived_at is not null then
        new.archived_at := coalesce(old.archived_at, statement_timestamp());
      end if;
    end if;
    if tg_table_name = 'folders' then
      if tg_op = 'INSERT' then
        check_parents := true;
      else
        check_parents := old.archived_at is not null and new.archived_at is null;
      end if;
      if check_parents then
        perform 1 from public.banks as b where b.user_id = new.user_id
          and b.id = new.bank_id and b.archived_at is null for share;
        if not found then
          raise exception 'Bank is unavailable or archived.' using errcode = '23503';
        end if;
      end if;
    end if;
  elsif tg_table_name = 'transactions' then
    new.activity := btrim(new.activity);
    if not isfinite(new.transaction_date)
      or new.transaction_date > (statement_timestamp() at time zone 'Asia/Kolkata')::date then
      raise exception 'Transaction date must be a finite date no later than today in Asia/Kolkata.'
        using errcode = '23514';
    end if;
    if tg_op = 'INSERT' then
      check_parents := true;
    else
      check_parents := new.folder_id is distinct from old.folder_id
        or new.category_id is distinct from old.category_id
        or (old.deleted_at is not null and new.deleted_at is null);
      if new.deleted_at is not null then
        new.deleted_at := coalesce(old.deleted_at, statement_timestamp());
      end if;
      if old.deleted_at is not null and new.deleted_at is not null
        and (to_jsonb(new) - 'updated_at' - 'deleted_at')
          is distinct from (to_jsonb(old) - 'updated_at' - 'deleted_at') then
        raise exception 'Restore a deleted transaction before editing it.' using errcode = '23514';
      end if;
    end if;

    -- Active records can only be created, edited or restored in an active bank.
    -- Soft deletion itself remains possible after the bank is archived.
    if new.deleted_at is null then
      perform 1 from public.banks as b where b.user_id = new.user_id
        and b.id = new.bank_id and b.archived_at is null for share;
      if not found then
        raise exception 'Bank is unavailable or archived.' using errcode = '23503';
      end if;
    end if;
    if check_parents then
      if new.folder_id is not null then
        perform 1 from public.folders as f where f.user_id = new.user_id
          and f.bank_id = new.bank_id and f.id = new.folder_id
          and f.archived_at is null for share;
        if not found then
          raise exception 'Folder is unavailable, belongs to another bank, or is archived.' using errcode = '23503';
        end if;
      end if;
      if new.category_id is not null then
        perform 1 from public.categories as c where c.user_id = new.user_id
          and c.id = new.category_id and c.archived_at is null for share;
        if not found then
          raise exception 'Category is unavailable or archived.' using errcode = '23503';
        end if;
      end if;
    end if;
  end if;
  return new;
end;
$$;

create function private.set_profile_age_reference()
returns trigger
language plpgsql security invoker
set search_path = ''
as $$
begin
  -- Only fires when the age field is supplied, not on ordinary profile edits.
  new.age_reference_date := case when new.age_at_reference is null then null
    else (statement_timestamp() at time zone 'Asia/Kolkata')::date end;
  return new;
end;
$$;
create trigger profiles_age_reference before insert or update of age_at_reference
  on public.profiles for each row execute function private.set_profile_age_reference();

create or replace function private.log_financial_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  row_data jsonb;
  event_action text;
  subject_id uuid;
begin
  if tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'updated_at') = (to_jsonb(old) - 'updated_at') then return new; end if;
  end if;
  if tg_op = 'DELETE' then
    row_data := to_jsonb(old);
    event_action := 'delete';
  else
    row_data := to_jsonb(new);
    event_action := case when tg_op = 'INSERT' then 'create' else 'update' end;
    if tg_op = 'UPDATE' then
      if tg_table_name = 'transactions' then
        if old.deleted_at is null and new.deleted_at is not null then event_action := 'delete';
        elsif old.deleted_at is not null and new.deleted_at is null then event_action := 'restore';
        end if;
      elsif tg_table_name in ('banks','folders','categories') then
        if old.archived_at is null and new.archived_at is not null then event_action := 'archive';
        elsif old.archived_at is not null and new.archived_at is null then event_action := 'restore';
        end if;
      end if;
    end if;
  end if;
  subject_id := coalesce(row_data->>'transaction_id', row_data->>'id', row_data->>'user_id')::uuid;
  insert into public.activity_logs (user_id, action, entity_type, entity_id, description)
    values ((row_data->>'user_id')::uuid, event_action, tg_table_name, subject_id,
      event_action || ' on ' || tg_table_name);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger banks_prepare before insert or update on public.banks
  for each row execute function private.prepare_financial_row();
create trigger banks_audit after insert or update or delete on public.banks
  for each row execute function private.log_financial_change();

-- Restore the four maintenance triggers paused solely for the backfill.
alter table public.folders enable trigger folders_prepare;
alter table public.folders enable trigger folders_audit;
alter table public.transactions enable trigger transactions_prepare;
alter table public.transactions enable trigger transactions_audit;

create policy banks_select_own on public.banks for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_verified_user()));
create policy banks_insert_own on public.banks for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_verified_user()));
create policy banks_update_own on public.banks for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_verified_user()))
  with check (user_id = (select auth.uid()) and (select private.is_verified_user()));

revoke all on table public.banks from public, anon, authenticated;
grant select on public.banks to authenticated;
grant insert (id, user_id, name) on public.banks to authenticated;
grant update (name, archived_at) on public.banks to authenticated;
-- Existing table policies and their verified-owner checks are not replaced.
grant insert (bank_id) on public.transactions to authenticated;
grant insert (bank_id) on public.folders to authenticated;
grant insert (age_at_reference) on public.profiles to authenticated;
grant update (age_at_reference) on public.profiles to authenticated;
-- age_reference_date is read-only for clients and stamped by the trigger.
-- bank_id is insert-only: changing a saved record's bank requires a future
-- explicit transfer workflow, rather than a hidden ordinary edit.
revoke all on function private.prepare_financial_row(), private.log_financial_change(),
  private.set_profile_age_reference() from public, anon, authenticated;

comment on table public.banks is
  'Private financial workspaces, not real banking accounts. Archive instead of hard-delete.';
comment on column public.transactions.bank_id is
  'Required private bank; independent of the optional legacy/future folder.';
comment on column public.transactions.folder_id is
  'Optional. Direct bank transactions need no folder. If set, owner AND bank must match the folder.';
comment on column public.transactions.category_id is
  'Optional category. Existing categories/ownership FK are retained; omission does not invent a category.';
comment on column public.profiles.age_at_reference is
  'Optional reported age in completed years, shared across all banks. Not a verified date of birth.';
comment on column public.profiles.age_reference_date is
  'Server-stamped Indian calendar date when age was supplied. Derive and label DOB/age earnings as estimates.';

-- Fail closed if the backfill could not map every existing record.
do $verify$
begin
  if exists (
    select 1 from public.transactions t
    left join public.banks b on b.user_id = t.user_id and b.id = t.bank_id
    where b.id is null
  ) or exists (
    select 1 from public.folders f
    left join public.banks b on b.user_id = f.user_id and b.id = f.bank_id
    where b.id is null
  ) then raise exception 'Backfill verification failed; all changes will be rolled back.';
  end if;
end;
$verify$;

commit;
