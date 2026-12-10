-- Ente Bank Phase 1: run this entire migration once in Supabase SQL Editor.
-- Five application tables. No passwords or stored financial totals.
begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant usage on schema public to authenticated;

create table public.profiles (
  user_id uuid primary key default auth.uid()
    references auth.users (id) on delete restrict,
  full_name text not null check (
    full_name = btrim(full_name) and char_length(full_name) between 1 and 120
  ),
  username text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp()
);

create table public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references public.profiles (user_id) on delete restrict,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  folder_type text not null check (folder_type in ('Personal', 'Business', 'Family', 'Custom')),
  description text check (char_length(description) <= 1000),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  archived_at timestamptz,
  constraint folders_owner_id_key unique (user_id, id)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references public.profiles (user_id) on delete restrict,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  description text check (char_length(description) <= 1000),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  archived_at timestamptz,
  constraint categories_owner_id_key unique (user_id, id)
);

create table public.transactions (
  -- Required client-generated UUID: generate once, reuse on every retry.
  transaction_id uuid primary key,
  user_id uuid not null default auth.uid()
    references public.profiles (user_id) on delete restrict,
  folder_id uuid not null,
  category_id uuid not null,
  activity text not null check (
    activity = btrim(activity) and char_length(activity) between 1 and 200
  ),
  -- numeric(18,2) would round BEFORE checks/triggers can inspect raw input.
  -- Unconstrained exact numeric plus checks rejects rather than rounds.
  amount numeric not null constraint transactions_amount_check check (
    amount > 0 and amount < 10000000000000000
    and amount <> 'NaN'::numeric and scale(amount) <= 2
  ),
  transaction_type text not null check (transaction_type in ('Income', 'Expense')),
  payment_method text not null check (
    payment_method in ('Cash', 'UPI', 'Bank Transfer', 'Card', 'Other')
  ),
  transaction_date date not null default (
    (statement_timestamp() at time zone 'Asia/Kolkata')::date
  ),
  notes text check (char_length(notes) <= 5000),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  deleted_at timestamptz,
  constraint transactions_folder_owner_fkey foreign key (user_id, folder_id)
    references public.folders (user_id, id) on delete restrict,
  constraint transactions_category_owner_fkey foreign key (user_id, category_id)
    references public.categories (user_id, id) on delete restrict
);

create table public.activity_logs (
  log_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  action text not null check (action in ('create', 'update', 'archive', 'restore', 'delete')),
  entity_type text not null check (
    entity_type in ('profiles', 'folders', 'categories', 'transactions')
  ),
  entity_id uuid not null,
  description text not null check (char_length(description) between 1 and 500),
  created_at timestamptz not null default statement_timestamp()
);

-- Archived names remain reserved for unambiguous restoration.
create unique index folders_owner_name_key on public.folders (user_id, lower(name));
create unique index categories_owner_name_key on public.categories (user_id, lower(name));
create index transactions_owner_date_idx
  on public.transactions (user_id, transaction_date desc, transaction_id desc)
  where deleted_at is null;
-- Full FK indexes include deleted transactions for parent integrity checks.
create index transactions_owner_folder_date_idx
  on public.transactions (user_id, folder_id, transaction_date desc);
create index transactions_owner_category_date_idx
  on public.transactions (user_id, category_id, transaction_date desc);
create index activity_logs_owner_date_idx
  on public.activity_logs (user_id, created_at desc, log_id desc);
create index activity_logs_entity_idx
  on public.activity_logs (user_id, entity_type, entity_id);

alter table public.profiles enable row level security;
alter table public.folders enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.activity_logs enable row level security;

-- Reads verification state without exposing Auth records or editable metadata.
create function private.is_verified_user()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users as u
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous, false)
  );
$$;

create function private.prepare_financial_row()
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
    then
      raise exception 'Ownership, identifiers and creation time are immutable.'
        using errcode = '23514';
    end if;
  else
    new.created_at := statement_timestamp();
  end if;
  new.updated_at := statement_timestamp();

  if tg_table_name = 'profiles' then
    new.username := lower(btrim(new.username));
    new.full_name := btrim(new.full_name);
  elsif tg_table_name in ('folders', 'categories') then
    new.name := btrim(new.name);
    if tg_op = 'UPDATE' then
      if new.archived_at is not null then
        new.archived_at := coalesce(old.archived_at, statement_timestamp());
      end if;
    end if;
  elsif tg_table_name = 'transactions' then
    new.activity := btrim(new.activity);
    -- A trigger, not a time-dependent CHECK, validates the moving date boundary.
    if not isfinite(new.transaction_date)
      or new.transaction_date > (statement_timestamp() at time zone 'Asia/Kolkata')::date
    then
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
    end if;

    if check_parents then
      -- SHARE locks serialize the check against concurrent parent archiving.
      perform 1 from public.folders as f
        where f.user_id = new.user_id and f.id = new.folder_id
          and f.archived_at is null for share;
      if not found then
        raise exception 'Folder is unavailable or archived.' using errcode = '23503';
      end if;
      perform 1 from public.categories as c
        where c.user_id = new.user_id and c.id = new.category_id
          and c.archived_at is null for share;
      if not found then
        raise exception 'Category is unavailable or archived.' using errcode = '23503';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- The only privileged writer of logs: this function is trigger-only.
create function private.log_financial_change()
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
    if (to_jsonb(new) - 'updated_at') = (to_jsonb(old) - 'updated_at') then
      return new;
    end if;
  end if;

  if tg_op = 'DELETE' then
    row_data := to_jsonb(old);
    event_action := 'delete';
  else
    row_data := to_jsonb(new);
    event_action := case when tg_op = 'INSERT' then 'create' else 'update' end;
    if tg_op = 'UPDATE' then
      if tg_table_name = 'transactions' then
        if old.deleted_at is null and new.deleted_at is not null then
          event_action := 'delete';
        elsif old.deleted_at is not null and new.deleted_at is null then
          event_action := 'restore';
        end if;
      elsif tg_table_name in ('folders', 'categories') then
        if old.archived_at is null and new.archived_at is not null then
          event_action := 'archive';
        elsif old.archived_at is not null and new.archived_at is null then
          event_action := 'restore';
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

create function private.seed_default_categories()
returns trigger
language plpgsql security invoker
set search_path = ''
as $$
begin
  insert into public.categories (user_id, name)
    select new.user_id, names.name
    from unnest(array[
      'Salary', 'Business Income', 'Vegetables', 'Groceries', 'Food', 'Stationery',
      'Clothing', 'Transport', 'Electricity', 'Internet', 'Mobile Recharge',
      'Medical', 'Family', 'Education', 'Personal Care', 'Entertainment', 'Gifts',
      'Travel', 'Debt', 'Loan Repayment', 'Savings', 'Investments', 'Interest',
      'Bank Charges', 'Insurance', 'Purchases', 'Client Payments', 'Office Expenses',
      'Advertising', 'Maintenance', 'Other'
    ]::text[]) as names(name);
  return new;
end;
$$;

create trigger profiles_prepare before insert or update on public.profiles
  for each row execute function private.prepare_financial_row();
create trigger folders_prepare before insert or update on public.folders
  for each row execute function private.prepare_financial_row();
create trigger categories_prepare before insert or update on public.categories
  for each row execute function private.prepare_financial_row();
create trigger transactions_prepare before insert or update on public.transactions
  for each row execute function private.prepare_financial_row();

create trigger profiles_audit after insert or update on public.profiles
  for each row execute function private.log_financial_change();
create trigger folders_audit after insert or update or delete on public.folders
  for each row execute function private.log_financial_change();
create trigger categories_audit after insert or update or delete on public.categories
  for each row execute function private.log_financial_change();
create trigger transactions_audit after insert or update or delete on public.transactions
  for each row execute function private.log_financial_change();
create trigger profiles_default_categories after insert on public.profiles
  for each row execute function private.seed_default_categories();

create policy profiles_select_own on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_verified_user()));
create policy profiles_insert_own on public.profiles for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_verified_user()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_verified_user()))
  with check (user_id = (select auth.uid()) and (select private.is_verified_user()));

create policy folders_select_own on public.folders for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_verified_user()));
create policy folders_insert_own on public.folders for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_verified_user()));
create policy folders_update_own on public.folders for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_verified_user()))
  with check (user_id = (select auth.uid()) and (select private.is_verified_user()));

create policy categories_select_own on public.categories for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_verified_user()));
create policy categories_insert_own on public.categories for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_verified_user()));
create policy categories_update_own on public.categories for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_verified_user()))
  with check (user_id = (select auth.uid()) and (select private.is_verified_user()));

create policy transactions_select_own on public.transactions for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_verified_user()));
create policy transactions_insert_own on public.transactions for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_verified_user()));
create policy transactions_update_own on public.transactions for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_verified_user()))
  with check (user_id = (select auth.uid()) and (select private.is_verified_user()));

create policy activity_logs_select_own on public.activity_logs for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_verified_user()));

-- Reset inherited API grants on these five new tables only.
revoke all on table public.profiles, public.folders, public.categories,
  public.transactions, public.activity_logs from public, anon, authenticated;
grant select on table public.profiles, public.folders, public.categories,
  public.transactions, public.activity_logs to authenticated;

grant insert (user_id, full_name, username) on public.profiles to authenticated;
grant update (full_name, username) on public.profiles to authenticated;
grant insert (id, user_id, name, folder_type, description) on public.folders to authenticated;
grant update (name, folder_type, description, archived_at) on public.folders to authenticated;
grant insert (id, user_id, name, description) on public.categories to authenticated;
grant update (name, description, archived_at) on public.categories to authenticated;
grant insert (transaction_id, user_id, folder_id, category_id, activity, amount,
  transaction_type, payment_method, transaction_date, notes)
  on public.transactions to authenticated;
grant update (folder_id, category_id, activity, amount, transaction_type,
  payment_method, transaction_date, notes, deleted_at)
  on public.transactions to authenticated;

-- No DELETE grants/policies. No direct log writes. Trigger functions are not
-- API-callable; only the verified-user predicate needs EXECUTE permission.
revoke all on function private.is_verified_user(), private.prepare_financial_row(),
  private.log_financial_change(), private.seed_default_categories()
  from public, anon, authenticated;
grant execute on function private.is_verified_user() to authenticated;

comment on column public.transactions.amount is
  'Exact INR numeric, maximum 16 integer and 2 fractional digits; unscaled to reject input before rounding.';
comment on column public.transactions.transaction_id is
  'Client-generated submission UUID. Reuse for retries; duplicate IDs fail with SQLSTATE 23505.';
comment on column public.transactions.transaction_date is
  'Indian calendar date; defaults to today in Asia/Kolkata, with no future or infinite dates.';
comment on table public.activity_logs is
  'Automatic action summaries, not full before/after snapshots. Client writes and deletes are denied.';

commit;
