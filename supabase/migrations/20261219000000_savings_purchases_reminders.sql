-- MANUAL REVIEW/APPLY ONLY, after all existing migrations. No existing balances are changed.
-- Purchases release reservations and record exactly one expense in one transaction.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';
do $$ begin
  if to_regclass('public.savings_goals') is null then raise exception 'Apply the planning migration first'; end if;
  if exists(select 1 from information_schema.columns where table_schema='public' and table_name='savings_goals' and column_name='reminder_days') then
    raise exception 'Savings enhancements already exist. Do not rerun this migration.';
  end if;
end $$;
alter table public.savings_goals add column reminder_days integer check(reminder_days in (0,1,3,7));
alter table public.savings_goals drop constraint savings_goals_status_check;
alter table public.savings_goals drop constraint savings_goals_check;
alter table public.savings_goals add constraint savings_goals_status_check check(status in ('ACTIVE','COMPLETED','CANCELLED','USED'));
alter table public.savings_goals add constraint savings_goals_check check(
  (status in ('CANCELLED','USED') and saved_amount=0) or
  (status='COMPLETED' and saved_amount>=target_amount) or
  (status='ACTIVE' and saved_amount<target_amount));
alter table public.goal_allocations drop constraint goal_allocations_kind_check;
alter table public.goal_allocations add constraint goal_allocations_kind_check check(kind in ('CONTRIBUTION','WITHDRAWAL','RELEASE','PURCHASE'));
alter table public.goal_allocations add column expense_transaction_id uuid;
alter table public.goal_allocations add constraint goal_purchase_expense_fk foreign key(user_id,bank_id,expense_transaction_id)
  references public.transactions(user_id,bank_id,transaction_id) on delete restrict;
alter table public.goal_allocations add constraint goal_purchase_link_check check((kind='PURCHASE')=(expense_transaction_id is not null));
create unique index goal_purchase_expense_unique on public.goal_allocations(user_id,bank_id,expense_transaction_id) where expense_transaction_id is not null;
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications drop constraint notifications_check;
alter table public.notifications add constraint notifications_kind_check check(kind in ('UPCOMING','DUE','OVERDUE','GOAL_COMPLETED','GOAL_UPCOMING','GOAL_DUE','GOAL_OVERDUE'));
alter table public.notifications add constraint notifications_check check(
 (kind in ('GOAL_COMPLETED','GOAL_UPCOMING','GOAL_DUE','GOAL_OVERDUE') and goal_id is not null and occurrence_id is null)
 or (kind in ('UPCOMING','DUE','OVERDUE') and occurrence_id is not null and goal_id is null));


create or replace function private.planning_transaction_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare o uuid; b uuid; tx uuid; reserved numeric; total numeric;
begin
  if tg_op='DELETE' then o:=old.user_id; b:=old.bank_id; tx:=old.transaction_id;
  else o:=new.user_id; b:=new.bank_id; tx:=new.transaction_id; end if;
  perform private.lock_planning_owner(o);
  if tg_op <> 'INSERT' and exists(select 1 from public.goal_allocations where user_id=o and expense_transaction_id=tx) then
    if tg_op='DELETE' then raise exception 'Linked savings purchases cannot be deleted' using errcode='23514'; end if;
    if (new.amount,new.activity,new.transaction_type,new.transaction_date,new.deleted_at,new.bank_id,new.user_id)
      is distinct from (old.amount,old.activity,old.transaction_type,old.transaction_date,old.deleted_at,old.bank_id,old.user_id) then
      raise exception 'Linked savings purchase details are immutable' using errcode='23514';
    end if;
  end if;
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

create or replace function private.planning_bank_guard() returns trigger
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
    exists(select 1 from public.savings_goals where user_id=old.user_id and bank_id=old.id and status not in ('CANCELLED','USED'))
    or exists(select 1 from public.recurring_payments where user_id=old.user_id and bank_id=old.id and status<>'CANCELLED')
  ) then raise exception 'Cancel savings goals and payment schedules before archiving this wallet' using errcode='23514'; end if;
  return new;
end $$;

create or replace function public.save_savings_goal(p_id uuid,p_bank_id uuid,p_name text,p_description text,p_target numeric,p_date date,p_initial numeric default 0,p_version timestamptz default null)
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
    if g.updated_at<>p_version or g.status in ('CANCELLED','USED') or g.bank_id<>p_bank_id or initial<>0 then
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

create or replace function public.allocate_savings(p_goal_id uuid,p_request_id uuid,p_amount numeric,p_withdraw boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare o uuid:=private.planning_owner(); g public.savings_goals; a public.goal_allocations; delta numeric;
begin
  perform private.lock_planning_owner(o);
  if p_amount is null or p_amount<=0 or p_amount>=10000000000000000 or scale(p_amount)>2 or p_amount='NaN'::numeric or p_withdraw is null then raise exception 'Invalid savings amount' using errcode='23514'; end if;
  delta:=case when p_withdraw then -p_amount else p_amount end;
  select * into a from public.goal_allocations where user_id=o and request_id=p_request_id;
  if found then
    if a.goal_id<>p_goal_id or a.amount<>delta or a.kind<>(case when p_withdraw then 'WITHDRAWAL' else 'CONTRIBUTION' end) then raise exception 'Request ID already used' using errcode='23514'; end if;
    return;
  end if;
  select * into g from public.savings_goals where id=p_goal_id and user_id=o;
  if not found or g.status in ('CANCELLED','USED') then raise exception 'Goal unavailable' using errcode='42501'; end if;
  perform private.planning_bank(o,g.bank_id);
  if p_withdraw and p_amount>g.saved_amount then raise exception 'Withdrawal exceeds saved amount' using errcode='23514'; end if;
  if not p_withdraw and p_amount>private.planning_balance(o,g.bank_id)-private.planning_reserved(o,g.bank_id) then raise exception 'Insufficient available balance' using errcode='23514'; end if;
  update public.savings_goals set saved_amount=saved_amount+delta,
    status=case when saved_amount+delta>=target_amount then 'COMPLETED' else 'ACTIVE' end,updated_at=clock_timestamp() where id=g.id;
  insert into public.goal_allocations(user_id,bank_id,goal_id,request_id,kind,amount)
    values(o,g.bank_id,g.id,p_request_id,case when p_withdraw then 'WITHDRAWAL' else 'CONTRIBUTION' end,delta);
end $$;

create function public.save_savings_goal_v2(p_id uuid,p_bank_id uuid,p_name text,p_description text,p_target numeric,p_date date,p_initial numeric default 0,p_version timestamptz default null,p_reminder integer default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare o uuid:=private.planning_owner(); g public.savings_goals;
begin
  perform private.lock_planning_owner(o);
  if p_reminder is not null and p_reminder not in (0,1,3,7) then raise exception 'Invalid goal reminder' using errcode='23514'; end if;
  select * into g from public.savings_goals where id=p_id and user_id=o;
  if found and p_version is null and g.reminder_days is distinct from p_reminder then raise exception 'Request ID already used with different reminder details' using errcode='23514'; end if;
  perform public.save_savings_goal(p_id,p_bank_id,p_name,p_description,p_target,p_date,p_initial,p_version);
  update public.savings_goals set reminder_days=p_reminder,
    updated_at=case when reminder_days is distinct from p_reminder then clock_timestamp() else updated_at end
    where id=p_id and user_id=o;
  return p_id;
end $$;

create function public.use_savings(p_goal_id uuid,p_request_id uuid,p_amount numeric,p_date date,p_activity text)
returns uuid language plpgsql security definer set search_path='' as $$
declare o uuid:=private.planning_owner(); g public.savings_goals; a public.goal_allocations; t public.transactions;
begin
  perform private.lock_planning_owner(o);
  if p_request_id is null or p_amount is null or p_amount<=0 or p_amount>=10000000000000000 or scale(p_amount)>2 or p_amount='NaN'::numeric
    or p_date is null or not isfinite(p_date) or p_date<date '1900-01-01' or p_date>(statement_timestamp() at time zone 'Asia/Kolkata')::date
    or p_activity is null or char_length(btrim(p_activity)) not between 1 and 200 or p_activity ~ '[[:cntrl:]]' then
    raise exception 'Enter a valid purchase amount, activity and date' using errcode='23514';
  end if;
  select * into a from public.goal_allocations where user_id=o and request_id=p_request_id;
  if found then
    select * into t from public.transactions where user_id=o and bank_id=a.bank_id and transaction_id=a.expense_transaction_id;
    if a.kind<>'PURCHASE' or a.goal_id<>p_goal_id or a.amount<>-p_amount or t.transaction_id is null
      or t.amount<>p_amount or t.transaction_date<>p_date or t.activity<>btrim(p_activity) then
      raise exception 'Request ID already used with different purchase details' using errcode='23514';
    end if;
    return a.expense_transaction_id;
  end if;
  select * into g from public.savings_goals where user_id=o and id=p_goal_id;
  if not found or g.status in ('CANCELLED','USED') then raise exception 'Goal unavailable or already used' using errcode='42501'; end if;
  perform private.planning_bank(o,g.bank_id);
  if p_amount>g.saved_amount then raise exception 'Purchase exceeds saved amount. Add savings first.' using errcode='23514'; end if;
  if p_amount>private.planning_balance(o,g.bank_id) then raise exception 'Insufficient available balance' using errcode='23514'; end if;
  -- Release this goal's matching reservation BEFORE inserting the expense. The
  -- ordinary transaction guard still protects every other goal's reservation.
  -- Any error rolls both writes and their notifications back together.
  update public.savings_goals set saved_amount=saved_amount-p_amount,
    status=case when saved_amount=p_amount then 'USED' when saved_amount-p_amount>=target_amount then 'COMPLETED' else 'ACTIVE' end,
    updated_at=clock_timestamp() where id=g.id;
  insert into public.transactions(transaction_id,user_id,bank_id,activity,amount,transaction_type,transaction_date,payment_method)
    values(p_request_id,o,g.bank_id,btrim(p_activity),p_amount,'Expense',p_date,'Other');
  insert into public.goal_allocations(user_id,bank_id,goal_id,request_id,kind,amount,expense_transaction_id)
    values(o,g.bank_id,g.id,p_request_id,'PURCHASE',-p_amount,p_request_id);
  return p_request_id;
end $$;

create or replace function private.goal_completed_notice() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status='COMPLETED' and (tg_op='INSERT' or old.status<>'COMPLETED') then
    insert into public.notifications(user_id,kind,title,body,goal_id)
    values(new.user_id,'GOAL_COMPLETED','Savings target reached',new.name || ' reached its target. Your savings are ready to use.',new.id)
    on conflict(user_id,goal_id) do update set kind=excluded.kind,title=excluded.title,body=excluded.body,read_at=null,updated_at=statement_timestamp();
  elsif tg_op='UPDATE' and (new.status in ('CANCELLED','USED') or (old.status='COMPLETED' and new.status<>'COMPLETED')) then
    update public.notifications set read_at=coalesce(read_at,statement_timestamp()) where user_id=new.user_id and goal_id=new.id;
  end if;
  return new;
end $$;

create function private.reconcile_goal_reminders(p_owner uuid) returns void
language plpgsql security definer set search_path='' as $$
declare today date:=(statement_timestamp() at time zone 'Asia/Kolkata')::date;
begin
  perform private.lock_planning_owner(p_owner);
  update public.notifications n set read_at=coalesce(n.read_at,statement_timestamp())
    where n.user_id=p_owner and n.kind in ('GOAL_UPCOMING','GOAL_DUE','GOAL_OVERDUE') and not exists(
      select 1 from public.savings_goals g where g.user_id=p_owner and g.id=n.goal_id and g.status='ACTIVE'
        and g.reminder_days is not null and g.target_date<=today+g.reminder_days);
  insert into public.notifications(user_id,kind,title,body,goal_id)
    select p_owner,case when g.target_date<today then 'GOAL_OVERDUE' when g.target_date=today then 'GOAL_DUE' else 'GOAL_UPCOMING' end,
      case when g.target_date<today then 'Savings goal overdue' when g.target_date=today then 'Savings goal due today' else 'Savings goal deadline approaching' end,
      g.name || ' has a target date of ' || g.target_date::text || '. Add savings when you are ready; no money has been moved.',g.id
    from public.savings_goals g where g.user_id=p_owner and g.status='ACTIVE' and g.reminder_days is not null and g.target_date<=today+g.reminder_days
    on conflict(user_id,goal_id) do update set kind=excluded.kind,title=excluded.title,body=excluded.body,
      read_at=case when public.notifications.kind<>excluded.kind or public.notifications.body<>excluded.body then null else public.notifications.read_at end,
      updated_at=case when public.notifications.kind<>excluded.kind or public.notifications.body<>excluded.body then statement_timestamp() else public.notifications.updated_at end;
end $$;


create or replace function public.planning_overview() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o uuid:=private.planning_owner(); result jsonb;
begin
  perform private.reconcile_planning(o);
  perform private.reconcile_goal_reminders(o);
  select jsonb_build_object(
    'savings_enhancements',true,
    'balances',coalesce((select jsonb_agg(jsonb_build_object('bank_id',b.id,'name',b.name,'total',private.planning_balance(o,b.id)::text,
      'reserved',private.planning_reserved(o,b.id)::text,'available',(private.planning_balance(o,b.id)-private.planning_reserved(o,b.id))::text)) from public.banks b where b.user_id=o and b.archived_at is null),'[]'::jsonb),
    'unread',(select count(*) from public.notifications where user_id=o and read_at is null),
    'notifications',coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc,n.id) from
      (select * from public.notifications where user_id=o order by created_at desc,id limit 20) n),'[]'::jsonb)
  ) into result;
  return result;
end $$;

revoke all on function private.reconcile_goal_reminders(uuid) from public,anon,authenticated,service_role;
revoke all on function public.save_savings_goal_v2(uuid,uuid,text,text,numeric,date,numeric,timestamptz,integer),
  public.use_savings(uuid,uuid,numeric,date,text) from public,anon,authenticated,service_role;
grant execute on function public.save_savings_goal_v2(uuid,uuid,text,text,numeric,date,numeric,timestamptz,integer),
  public.use_savings(uuid,uuid,numeric,date,text) to authenticated;
notify pgrst,'reload schema';
commit;
