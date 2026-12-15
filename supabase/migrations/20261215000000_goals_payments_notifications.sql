-- MANUAL REVIEW/APPLY ONLY. Never run automatically against production.
-- Requires all migrations through 20261210000000_wallet_account_deletion.sql.
-- Adds no expenses or allocations on migration. Preserves all existing rows.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';

do $$ begin
  if to_regprocedure('public.current_account_access()') is null
    or to_regprocedure('public.delete_own_wallet(uuid)') is null then
    raise exception 'Apply the existing account-controls and wallet-deletion migrations first';
  end if;
  if to_regclass('public.savings_goals') is not null then
    raise exception 'Planning tables already exist. Do not rerun; inspect migration history.';
  end if;
end $$;

create function private.is_planning_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_verified_user() and exists (
    select 1 from public.account_roles where user_id = auth.uid() and role = 'USER'
  );
$$;
revoke all on function private.is_planning_user() from public, anon, authenticated, service_role;
grant execute on function private.is_planning_user() to authenticated;

create function private.planning_owner() returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_planning_user() then
    raise exception 'An active verified USER account is required' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

-- One owner-scoped transaction lock serializes reservations, expenses, bank
-- archival and payment recording. No shared global lock across ordinary users.
create function private.lock_planning_owner(p_owner uuid) returns void
language sql volatile security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('ente-planning:' || p_owner::text, 0));
$$;

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete restrict,
  bank_id uuid not null,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 100),
  description text not null default '' check (char_length(description) <= 1000),
  target_amount numeric not null check (target_amount > 0 and target_amount < 10000000000000000 and scale(target_amount) <= 2),
  saved_amount numeric not null default 0 check (saved_amount >= 0 and saved_amount < 10000000000000000 and scale(saved_amount) <= 2),
  target_date date not null check (isfinite(target_date) and target_date between date '1900-01-01' and date '9999-12-31'),
  status text not null default 'ACTIVE' check (status in ('ACTIVE','COMPLETED','CANCELLED')),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  unique(user_id,id), unique(user_id,bank_id,id),
  foreign key(user_id,bank_id) references public.banks(user_id,id) on delete restrict,
  check ((status = 'CANCELLED' and saved_amount = 0)
    or (status = 'COMPLETED' and saved_amount >= target_amount)
    or (status = 'ACTIVE' and saved_amount < target_amount))
);

create table public.goal_allocations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  bank_id uuid not null,
  goal_id uuid not null,
  request_id uuid not null,
  kind text not null check (kind in ('CONTRIBUTION','WITHDRAWAL','RELEASE')),
  amount numeric not null check (amount <> 0 and abs(amount) < 10000000000000000 and scale(amount) <= 2),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  unique(user_id,request_id),
  foreign key(user_id,bank_id,goal_id) references public.savings_goals(user_id,bank_id,id) on delete restrict,
  check ((kind = 'CONTRIBUTION' and amount > 0) or (kind <> 'CONTRIBUTION' and amount < 0))
);

create table public.recurring_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete restrict,
  bank_id uuid not null,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 100),
  description text not null default '' check (char_length(description) <= 1000),
  amount numeric not null check (amount > 0 and amount < 10000000000000000 and scale(amount) <= 2),
  frequency text not null check (frequency in ('WEEKLY','MONTHLY','QUARTERLY','YEARLY')),
  anchor_date date not null check (isfinite(anchor_date) and anchor_date between date '1900-01-01' and date '9999-12-31'),
  next_index integer not null default 0 check (next_index between 0 and 1000000),
  reminder_days integer not null check (reminder_days in (0,1,3,7)),
  status text not null default 'ACTIVE' check (status in ('ACTIVE','PAUSED','CANCELLED')),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  unique(user_id,id), unique(user_id,bank_id,id),
  foreign key(user_id,bank_id) references public.banks(user_id,id) on delete restrict
);

alter table public.transactions add constraint transactions_planning_owner_bank_key unique(user_id,bank_id,transaction_id);

create table public.payment_occurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  bank_id uuid not null,
  payment_id uuid not null,
  due_date date not null check (isfinite(due_date)),
  amount numeric not null check (amount > 0 and amount < 10000000000000000 and scale(amount) <= 2),
  status text not null default 'PENDING' check (status in ('PENDING','PAID','CANCELLED')),
  paid_amount numeric check (paid_amount > 0 and paid_amount < 10000000000000000 and scale(paid_amount) <= 2),
  paid_date date check (isfinite(paid_date)),
  expense_transaction_id uuid,
  payment_request_id uuid,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  unique(user_id,id), unique(user_id,payment_id,due_date),
  unique(user_id,payment_request_id), unique(user_id,bank_id,expense_transaction_id),
  foreign key(user_id,bank_id,payment_id) references public.recurring_payments(user_id,bank_id,id) on delete restrict,
  foreign key(user_id,bank_id,expense_transaction_id) references public.transactions(user_id,bank_id,transaction_id) on delete restrict,
  check ((status = 'PAID' and paid_amount is not null and paid_date is not null and expense_transaction_id is not null and payment_request_id is not null)
    or (status <> 'PAID' and paid_amount is null and paid_date is null and expense_transaction_id is null and payment_request_id is null))
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete restrict,
  kind text not null check (kind in ('UPCOMING','DUE','OVERDUE','GOAL_COMPLETED')),
  title text not null check (char_length(title) between 1 and 160),
  body text not null check (char_length(body) <= 1000),
  goal_id uuid,
  occurrence_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  unique(user_id,goal_id), unique(user_id,occurrence_id),
  foreign key(user_id,goal_id) references public.savings_goals(user_id,id) on delete restrict,
  foreign key(user_id,occurrence_id) references public.payment_occurrences(user_id,id) on delete restrict,
  check ((kind = 'GOAL_COMPLETED' and goal_id is not null and occurrence_id is null)
    or (kind <> 'GOAL_COMPLETED' and occurrence_id is not null and goal_id is null))
);

create index savings_goals_bank_idx on public.savings_goals(user_id,bank_id,status);
create index goal_allocations_history_idx on public.goal_allocations(user_id,goal_id,created_at desc,id);
create index recurring_payments_bank_idx on public.recurring_payments(user_id,bank_id,status);
create index payment_occurrences_due_idx on public.payment_occurrences(user_id,status,due_date,id);
create index notifications_unread_idx on public.notifications(user_id,created_at desc,id) where read_at is null;
create index notifications_history_idx on public.notifications(user_id,created_at desc,id);
create index transactions_live_balance_idx on public.transactions(user_id,bank_id) include(amount,transaction_type) where deleted_at is null;

-- Explicit statements let SQL Editor's preflight scanner detect RLS too.
-- These run in the same transaction as CREATE TABLE, before any API access.
alter table public.savings_goals enable row level security;
alter table public.goal_allocations enable row level security;
alter table public.recurring_payments enable row level security;
alter table public.payment_occurrences enable row level security;
alter table public.notifications enable row level security;

do $$ declare t text; begin
  foreach t in array array['savings_goals','goal_allocations','recurring_payments','payment_occurrences','notifications'] loop
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy planning_owner_select on public.%I for select to authenticated using (user_id = (select auth.uid()) and (select private.is_planning_user()))', t);
  end loop;
end $$;

create function private.planning_balance(p_owner uuid,p_bank uuid) returns numeric
language sql volatile security definer set search_path = '' as $$
  select coalesce(sum(case when transaction_type = 'Income' then amount else -amount end),0)
  from public.transactions where user_id=p_owner and bank_id=p_bank and deleted_at is null;
$$;
create function private.planning_reserved(p_owner uuid,p_bank uuid) returns numeric
language sql volatile security definer set search_path = '' as $$
  select coalesce(sum(saved_amount),0) from public.savings_goals
  where user_id=p_owner and bank_id=p_bank and status <> 'CANCELLED';
$$;
create function private.planning_bank(p_owner uuid,p_bank uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.banks where user_id=p_owner and id=p_bank and archived_at is null) then
    raise exception 'Wallet unavailable or archived' using errcode='42501';
  end if;
end $$;

create function private.planning_write_lock() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then perform private.lock_planning_owner(auth.uid()); end if;
  return null;
end $$;
-- Statement triggers run before row locks, keeping lock order consistent for
-- ordinary authenticated writes and for RPCs that subsequently write transactions.
create trigger planning_statement_lock before insert or update or delete on public.transactions
  for each statement execute function private.planning_write_lock();
create trigger planning_statement_lock before update or delete on public.banks
  for each statement execute function private.planning_write_lock();

create function private.planning_transaction_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare o uuid; b uuid; tx uuid; reserved numeric; total numeric;
begin
  if tg_op='DELETE' then o:=old.user_id; b:=old.bank_id; tx:=old.transaction_id;
  else o:=new.user_id; b:=new.bank_id; tx:=new.transaction_id; end if;
  perform private.lock_planning_owner(o);
  if tg_op <> 'INSERT' and exists(select 1 from public.payment_occurrences where user_id=o and expense_transaction_id=tx) then
    if tg_op='DELETE' then raise exception 'Linked payment expenses cannot be deleted' using errcode='23514'; end if;
    if (new.amount,new.transaction_type,new.transaction_date,new.deleted_at,new.bank_id,new.user_id)
      is distinct from (old.amount,old.transaction_type,old.transaction_date,old.deleted_at,old.bank_id,old.user_id) then
      raise exception 'Linked payment amount, date and ownership are immutable' using errcode='23514';
    end if;
  end if;
  reserved:=private.planning_reserved(o,b);
  if reserved>0 then
    select coalesce(sum(case when transaction_type='Income' then amount else -amount end),0) into total
      from public.transactions where user_id=o and bank_id=b and deleted_at is null and transaction_id<>tx;
    if tg_op<>'DELETE' and new.deleted_at is null then
      total:=total+case when new.transaction_type='Income' then new.amount else -new.amount end;
    end if;
    if total<reserved then raise exception 'Release reserved savings before reducing this wallet balance' using errcode='23514'; end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger aaa_planning_transaction_guard before insert or update or delete on public.transactions
  for each row execute function private.planning_transaction_guard();

create function private.planning_bank_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_planning_owner(old.user_id);
  if tg_op='DELETE' then
    if exists(select 1 from public.savings_goals where user_id=old.user_id and bank_id=old.id)
      or exists(select 1 from public.recurring_payments where user_id=old.user_id and bank_id=old.id) then
      raise exception 'Keep wallets with savings or payment history; cancel plans and archive instead' using errcode='23514';
    end if;
    return old;
  end if;
  if old.archived_at is null and new.archived_at is not null and (
    exists(select 1 from public.savings_goals where user_id=old.user_id and bank_id=old.id and status<>'CANCELLED')
    or exists(select 1 from public.recurring_payments where user_id=old.user_id and bank_id=old.id and status<>'CANCELLED')
  ) then raise exception 'Cancel savings goals and payment schedules before archiving this wallet' using errcode='23514'; end if;
  return new;
end $$;
create trigger aaa_planning_bank_guard before update or delete on public.banks
  for each row execute function private.planning_bank_guard();

create function private.goal_completed_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status='COMPLETED' and (tg_op='INSERT' or old.status<>'COMPLETED') then
    insert into public.notifications(user_id,kind,title,body,goal_id)
    values(new.user_id,'GOAL_COMPLETED','Savings goal completed',new.name || ' reached its target. Funds remain reserved.',new.id)
    on conflict(user_id,goal_id) do update set body=excluded.body,read_at=null,updated_at=statement_timestamp();
  end if;
  return new;
end $$;
create trigger goal_completed_notice after insert or update on public.savings_goals
  for each row execute function private.goal_completed_notice();

create function public.save_savings_goal(p_id uuid,p_bank_id uuid,p_name text,p_description text,p_target numeric,p_date date,p_initial numeric default 0,p_version timestamptz default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare o uuid:=private.planning_owner(); g public.savings_goals; initial numeric:=coalesce(p_initial,0);
begin
  perform private.lock_planning_owner(o);
  perform private.planning_bank(o,p_bank_id);
  select * into g from public.savings_goals where id=p_id and user_id=o;
  if found then
    if p_version is null then
      if (g.bank_id,g.name,g.description,g.target_amount,g.target_date) is distinct from (p_bank_id,btrim(p_name),coalesce(p_description,''),p_target,p_date)
        or initial<>coalesce((select sum(amount) from public.goal_allocations where user_id=o and goal_id=p_id and request_id=p_id),0) then
        raise exception 'Request ID already used with different goal details' using errcode='23514';
      end if;
      return p_id;
    end if;
    if g.updated_at<>p_version or g.status='CANCELLED' or g.bank_id<>p_bank_id or initial<>0 then
      raise exception 'Goal changed; refresh before editing. Linked wallet is immutable.' using errcode='23514';
    end if;
    update public.savings_goals set name=btrim(p_name),description=coalesce(p_description,''),target_amount=p_target,target_date=p_date,
      status=case when saved_amount>=p_target then 'COMPLETED' else 'ACTIVE' end,updated_at=clock_timestamp() where id=p_id;
  else
    if p_version is not null then raise exception 'Goal unavailable' using errcode='42501'; end if;
    if initial<0 or scale(initial)>2 or initial>=10000000000000000 or initial='NaN'::numeric then raise exception 'Invalid initial savings' using errcode='23514'; end if;
    if initial>0 and initial>private.planning_balance(o,p_bank_id)-private.planning_reserved(o,p_bank_id) then raise exception 'Insufficient available balance' using errcode='23514'; end if;
    insert into public.savings_goals(id,user_id,bank_id,name,description,target_amount,target_date,saved_amount,status)
      values(p_id,o,p_bank_id,btrim(p_name),coalesce(p_description,''),p_target,p_date,initial,case when initial>=p_target then 'COMPLETED' else 'ACTIVE' end);
    if initial>0 then insert into public.goal_allocations(user_id,bank_id,goal_id,request_id,kind,amount) values(o,p_bank_id,p_id,p_id,'CONTRIBUTION',initial); end if;
  end if;
  return p_id;
end $$;

create function public.allocate_savings(p_goal_id uuid,p_request_id uuid,p_amount numeric,p_withdraw boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare o uuid:=private.planning_owner(); g public.savings_goals; a public.goal_allocations; delta numeric;
begin
  perform private.lock_planning_owner(o);
  if p_amount is null or p_amount<=0 or p_amount>=10000000000000000 or scale(p_amount)>2 or p_amount='NaN'::numeric or p_withdraw is null then raise exception 'Invalid savings amount' using errcode='23514'; end if;
  delta:=case when p_withdraw then -p_amount else p_amount end;
  select * into a from public.goal_allocations where user_id=o and request_id=p_request_id;
  if found then
    if a.goal_id<>p_goal_id or a.amount<>delta or a.kind='RELEASE' then raise exception 'Request ID already used' using errcode='23514'; end if;
    return;
  end if;
  select * into g from public.savings_goals where id=p_goal_id and user_id=o;
  if not found or g.status='CANCELLED' then raise exception 'Goal unavailable' using errcode='42501'; end if;
  perform private.planning_bank(o,g.bank_id);
  if p_withdraw and p_amount>g.saved_amount then raise exception 'Withdrawal exceeds saved amount' using errcode='23514'; end if;
  if not p_withdraw and p_amount>private.planning_balance(o,g.bank_id)-private.planning_reserved(o,g.bank_id) then raise exception 'Insufficient available balance' using errcode='23514'; end if;
  update public.savings_goals set saved_amount=saved_amount+delta,
    status=case when saved_amount+delta>=target_amount then 'COMPLETED' else 'ACTIVE' end,updated_at=clock_timestamp() where id=g.id;
  insert into public.goal_allocations(user_id,bank_id,goal_id,request_id,kind,amount)
    values(o,g.bank_id,g.id,p_request_id,case when p_withdraw then 'WITHDRAWAL' else 'CONTRIBUTION' end,delta);
end $$;

create function public.cancel_savings_goal(p_id uuid,p_version timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare o uuid:=private.planning_owner(); g public.savings_goals;
begin
  perform private.lock_planning_owner(o);
  select * into g from public.savings_goals where user_id=o and id=p_id;
  if not found then raise exception 'Goal unavailable' using errcode='42501'; end if;
  if g.status='CANCELLED' then return; end if;
  if g.updated_at is distinct from p_version then raise exception 'Goal changed; refresh first' using errcode='23514'; end if;
  if g.saved_amount>0 then insert into public.goal_allocations(user_id,bank_id,goal_id,request_id,kind,amount)
    values(o,g.bank_id,g.id,gen_random_uuid(),'RELEASE',-g.saved_amount); end if;
  update public.savings_goals set status='CANCELLED',saved_amount=0,updated_at=clock_timestamp() where id=g.id;
end $$;

-- Anchored recurrence: Jan 31 -> Feb last day -> Mar 31; Feb 29 returns in
-- leap years. Never repeatedly add an interval to a previously clamped date.
create function private.payment_due(p_anchor date,p_frequency text,p_index integer) returns date
language plpgsql immutable set search_path = '' as $$
declare months integer; y integer; m integer; d integer; result date;
begin
  if p_index<0 then raise exception 'Invalid recurrence index'; end if;
  if p_frequency='WEEKLY' then
    result:=p_anchor + p_index*7;
    if result>date '9999-12-31' then return null; end if;
    return result;
  end if;
  months:=(extract(year from p_anchor)::integer*12+extract(month from p_anchor)::integer-1)
    +p_index*case p_frequency when 'MONTHLY' then 1 when 'QUARTERLY' then 3 when 'YEARLY' then 12 else null end;
  y:=months/12; m:=months%12+1;
  if y>9999 or months is null then return null; end if;
  d:=least(extract(day from p_anchor)::integer,extract(day from (make_date(y,m,1)+interval '1 month - 1 day'))::integer);
  return make_date(y,m,d);
end $$;

create function private.reconcile_planning(p_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.recurring_payments; due date; idx integer; today date:=(statement_timestamp() at time zone 'Asia/Kolkata')::date; has_future boolean;
begin
  perform private.lock_planning_owner(p_owner);
  for s in select r.* from public.recurring_payments r join public.banks b on b.user_id=r.user_id and b.id=r.bank_id
    where r.user_id=p_owner and r.status='ACTIVE' and b.archived_at is null loop
    idx:=s.next_index;
    select exists(select 1 from public.payment_occurrences where user_id=p_owner and payment_id=s.id and status='PENDING' and due_date>today) into has_future;
    loop
      due:=private.payment_due(s.anchor_date,s.frequency,idx);
      exit when due is null or (due>today and has_future);
      insert into public.payment_occurrences(user_id,bank_id,payment_id,due_date,amount) values(p_owner,s.bank_id,s.id,due,s.amount)
        on conflict(user_id,payment_id,due_date) do update set status='PENDING',amount=excluded.amount,updated_at=statement_timestamp()
          where public.payment_occurrences.status='CANCELLED';
      idx:=idx+1;
      -- If an edited/resumed anchor collides with a previously paid date,
      -- continue until there is a genuinely pending future occurrence.
      if due>today then
        select exists(select 1 from public.payment_occurrences where user_id=p_owner and payment_id=s.id and status='PENDING' and due_date>today) into has_future;
      end if;
    end loop;
    if idx<>s.next_index then update public.recurring_payments set next_index=idx where id=s.id; end if;
    if due is null then update public.recurring_payments set status='PAUSED',updated_at=clock_timestamp() where id=s.id; end if;
  end loop;
  insert into public.notifications(user_id,kind,title,body,occurrence_id)
    select p_owner,case when p.due_date<today then 'OVERDUE' when p.due_date=today then 'DUE' else 'UPCOMING' end,
      case when p.due_date<today then 'Payment overdue' when p.due_date=today then 'Payment due today' else 'Upcoming payment' end,
      r.name || ' is due on ' || p.due_date::text || '. No money has been deducted.',p.id
    from public.payment_occurrences p join public.recurring_payments r on r.user_id=p.user_id and r.id=p.payment_id
    where p.user_id=p_owner and p.status='PENDING' and p.due_date<=today+r.reminder_days
      and (r.status='ACTIVE' or p.due_date<=today)
    on conflict(user_id,occurrence_id) do update set kind=excluded.kind,title=excluded.title,body=excluded.body,
      read_at=case when public.notifications.kind<>excluded.kind then null else public.notifications.read_at end,
      updated_at=case when public.notifications.kind<>excluded.kind then statement_timestamp() else public.notifications.updated_at end;
end $$;

create function public.save_recurring_payment(p_id uuid,p_bank_id uuid,p_name text,p_description text,p_amount numeric,p_frequency text,p_date date,p_reminder integer,p_version timestamptz default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare o uuid:=private.planning_owner(); s public.recurring_payments; next_due date;
begin
  perform private.lock_planning_owner(o);
  perform private.planning_bank(o,p_bank_id);
  perform private.reconcile_planning(o);
  select * into s from public.recurring_payments where user_id=o and id=p_id;
  if found then
    if p_version is null then
      if (s.bank_id,s.name,s.description,s.amount,s.frequency,s.anchor_date,s.reminder_days)
        is distinct from (p_bank_id,btrim(p_name),coalesce(p_description,''),p_amount,p_frequency,p_date,p_reminder) then raise exception 'Request ID already used' using errcode='23514'; end if;
      return p_id;
    end if;
    if s.status='CANCELLED' or s.bank_id<>p_bank_id or s.updated_at<>p_version then raise exception 'Schedule changed; refresh first. Linked wallet is immutable.' using errcode='23514'; end if;
    select min(due_date) into next_due from public.payment_occurrences where user_id=o and payment_id=p_id and status='PENDING' and due_date>=(statement_timestamp() at time zone 'Asia/Kolkata')::date;
    if p_date is distinct from coalesce(next_due,private.payment_due(s.anchor_date,s.frequency,s.next_index)) or p_frequency<>s.frequency then
      -- Existing unpaid occurrences retain their original dates/amounts.
      -- Future projections can be replaced; due/overdue obligations are kept.
      update public.payment_occurrences set status='CANCELLED',updated_at=clock_timestamp()
        where user_id=o and payment_id=p_id and status='PENDING' and due_date>(statement_timestamp() at time zone 'Asia/Kolkata')::date;
      update public.notifications n set read_at=coalesce(read_at,statement_timestamp()) where n.user_id=o and exists(
        select 1 from public.payment_occurrences p where p.id=n.occurrence_id and p.status='CANCELLED');
      update public.recurring_payments set anchor_date=p_date,next_index=0 where id=p_id;
    end if;
    update public.recurring_payments set name=btrim(p_name),description=coalesce(p_description,''),amount=p_amount,
      frequency=p_frequency,reminder_days=p_reminder,updated_at=clock_timestamp() where id=p_id;
  else
    if p_version is not null then raise exception 'Schedule unavailable' using errcode='42501'; end if;
    insert into public.recurring_payments(id,user_id,bank_id,name,description,amount,frequency,anchor_date,reminder_days)
      values(p_id,o,p_bank_id,btrim(p_name),coalesce(p_description,''),p_amount,p_frequency,p_date,p_reminder);
  end if;
  perform private.reconcile_planning(o);
  return p_id;
end $$;

create function public.set_recurring_status(p_id uuid,p_status text,p_version timestamptz,p_resume_date date default null) returns void
language plpgsql security definer set search_path = '' as $$
declare o uuid:=private.planning_owner(); s public.recurring_payments; today date:=(statement_timestamp() at time zone 'Asia/Kolkata')::date;
begin
  perform private.lock_planning_owner(o);
  perform private.reconcile_planning(o);
  select * into s from public.recurring_payments where user_id=o and id=p_id;
  if not found then raise exception 'Schedule unavailable' using errcode='42501'; end if;
  if p_status not in ('ACTIVE','PAUSED','CANCELLED') or p_status is null then raise exception 'Invalid status' using errcode='23514'; end if;
  if s.status=p_status then return; end if;
  if s.status='CANCELLED' or s.updated_at is distinct from p_version then raise exception 'Schedule changed; refresh first' using errcode='23514'; end if;
  if p_status='ACTIVE' then
    perform private.planning_bank(o,s.bank_id);
    if p_resume_date is null or not isfinite(p_resume_date) or p_resume_date<today or p_resume_date>date '9999-12-31' then raise exception 'Choose a resume date on or after today' using errcode='23514'; end if;
    update public.payment_occurrences set status='CANCELLED',updated_at=clock_timestamp()
      where user_id=o and payment_id=p_id and status='PENDING' and due_date>today;
    update public.notifications n set read_at=coalesce(read_at,statement_timestamp()) where n.user_id=o and exists(
      select 1 from public.payment_occurrences p where p.id=n.occurrence_id and p.status='CANCELLED');
    update public.recurring_payments set anchor_date=p_resume_date,next_index=0 where id=p_id;
  end if;
  update public.recurring_payments set status=p_status,updated_at=clock_timestamp() where id=p_id;
  if p_status='CANCELLED' then
    update public.payment_occurrences set status='CANCELLED',updated_at=clock_timestamp() where user_id=o and payment_id=p_id and status='PENDING' and due_date>today;
    update public.notifications n set read_at=coalesce(read_at,statement_timestamp()) where n.user_id=o and exists(
      select 1 from public.payment_occurrences p where p.id=n.occurrence_id and p.status='CANCELLED');
  end if;
  perform private.reconcile_planning(o);
end $$;

create function public.record_recurring_payment(p_occurrence_id uuid,p_request_id uuid,p_amount numeric,p_date date,p_existing_expense uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare o uuid:=private.planning_owner(); p public.payment_occurrences; t public.transactions; tx uuid; payment_name text;
begin
  perform private.lock_planning_owner(o);
  select * into p from public.payment_occurrences where user_id=o and id=p_occurrence_id;
  if not found then raise exception 'Payment unavailable' using errcode='42501'; end if;
  if p.status='PAID' then
    if p.payment_request_id=p_request_id and p.paid_amount=p_amount and p.paid_date=p_date
      and (p_existing_expense is null or p_existing_expense=p.expense_transaction_id) then return p.expense_transaction_id; end if;
    raise exception 'Payment already recorded' using errcode='23514';
  end if;
  if p.status<>'PENDING' then raise exception 'Occurrence cancelled' using errcode='23514'; end if;
  perform private.planning_bank(o,p.bank_id);
  if p_amount is null or p_amount<=0 or p_amount>=10000000000000000 or scale(p_amount)>2 or p_amount='NaN'::numeric
    or p_date is null or not isfinite(p_date) or p_date<date '1900-01-01' or p_date>(statement_timestamp() at time zone 'Asia/Kolkata')::date then
    raise exception 'Choose a positive exact amount and a valid payment date no later than today' using errcode='23514';
  end if;
  if p_existing_expense is not null then
    select * into t from public.transactions where user_id=o and bank_id=p.bank_id and transaction_id=p_existing_expense
      and transaction_type='Expense' and deleted_at is null and amount=p_amount and transaction_date=p_date;
    if not found then raise exception 'Select a matching expense in the same wallet with the confirmed amount and date' using errcode='23514'; end if;
    tx:=t.transaction_id;
  else
    select name into payment_name from public.recurring_payments where user_id=o and id=p.payment_id;
    tx:=p_request_id;
    insert into public.transactions(transaction_id,user_id,bank_id,activity,amount,transaction_type,transaction_date,payment_method)
      values(tx,o,p.bank_id,payment_name,p_amount,'Expense',p_date,'Other');
  end if;
  update public.payment_occurrences set status='PAID',paid_amount=p_amount,paid_date=p_date,expense_transaction_id=tx,
    payment_request_id=p_request_id,updated_at=clock_timestamp() where id=p.id;
  update public.notifications set read_at=coalesce(read_at,statement_timestamp()),updated_at=statement_timestamp() where user_id=o and occurrence_id=p.id;
  perform private.reconcile_planning(o);
  return tx;
end $$;

create function public.planning_overview() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o uuid:=private.planning_owner(); result jsonb;
begin
  perform private.reconcile_planning(o);
  select jsonb_build_object(
    'balances',coalesce((select jsonb_agg(jsonb_build_object('bank_id',b.id,'name',b.name,'total',private.planning_balance(o,b.id)::text,
      'reserved',private.planning_reserved(o,b.id)::text,'available',(private.planning_balance(o,b.id)-private.planning_reserved(o,b.id))::text)) from public.banks b where b.user_id=o and b.archived_at is null),'[]'::jsonb),
    'unread',(select count(*) from public.notifications where user_id=o and read_at is null),
    'notifications',coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc,n.id) from
      (select * from public.notifications where user_id=o order by created_at desc,id limit 20) n),'[]'::jsonb)
  ) into result;
  return result;
end $$;

create function public.planning_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o uuid:=private.planning_owner(); overview jsonb;
begin
  overview:=public.planning_overview();
  return overview || jsonb_build_object(
    'goals',coalesce((select jsonb_agg(to_jsonb(g)||jsonb_build_object('target_amount',g.target_amount::text,'saved_amount',g.saved_amount::text) order by g.created_at desc,g.id) from public.savings_goals g where g.user_id=o),'[]'::jsonb),
    'allocations',coalesce((select jsonb_agg(to_jsonb(a)||jsonb_build_object('amount',a.amount::text) order by a.created_at desc,a.id) from public.goal_allocations a where a.user_id=o),'[]'::jsonb),
    'payments',coalesce((select jsonb_agg(to_jsonb(r)||jsonb_build_object('amount',r.amount::text,'next_date',coalesce(
      (select min(p.due_date) from public.payment_occurrences p where p.user_id=o and p.payment_id=r.id and p.status='PENDING' and p.due_date>=(statement_timestamp() at time zone 'Asia/Kolkata')::date),private.payment_due(r.anchor_date,r.frequency,r.next_index))) order by r.created_at desc,r.id) from public.recurring_payments r where r.user_id=o),'[]'::jsonb),
    'occurrences',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('amount',p.amount::text,'paid_amount',p.paid_amount::text) order by p.due_date,p.id) from public.payment_occurrences p where p.user_id=o),'[]'::jsonb)
  );
end $$;

create function public.read_planning_notifications(p_id uuid default null,p_all boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare o uuid:=private.planning_owner();
begin
  update public.notifications set read_at=coalesce(read_at,statement_timestamp()),updated_at=statement_timestamp()
    where user_id=o and (p_all is true or id=p_id);
end $$;

-- Auth deletion is the sole intentional exception to history retention. This
-- hook runs before existing cleanup; both hooks and the Auth delete roll back
-- together on any error, including the original protected-admin check.
create function private.cleanup_planning_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(829031,1);
  perform private.lock_planning_owner(old.id);
  delete from public.notifications where user_id=old.id;
  delete from public.payment_occurrences where user_id=old.id;
  delete from public.recurring_payments where user_id=old.id;
  delete from public.goal_allocations where user_id=old.id;
  delete from public.savings_goals where user_id=old.id;
  return old;
end $$;
create trigger aaa_cleanup_planning_account before delete on auth.users
  for each row execute function private.cleanup_planning_account();

-- Explicit allowlist: helpers are private and are never callable through RPC.
do $$ declare r record; begin
  for r in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='private' and p.proname in ('planning_owner','lock_planning_owner','planning_balance','planning_reserved','planning_bank',
      'planning_write_lock','planning_transaction_guard','planning_bank_guard','goal_completed_notice','payment_due','reconcile_planning','cleanup_planning_account') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role',r.signature);
  end loop;
  for r in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('save_savings_goal','allocate_savings','cancel_savings_goal','save_recurring_payment',
      'set_recurring_status','record_recurring_payment','planning_overview','planning_data','read_planning_notifications') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role',r.signature);
    execute format('grant execute on function %s to authenticated',r.signature);
  end loop;
end $$;
notify pgrst,'reload schema';
commit;
