-- MANUAL REVIEW/APPLY ONLY, once, after the planning migration (20261215000000).
-- Applying this file deletes no data. A confirmed owner deletion removes the
-- selected wallet AND its savings, payment, notification and financial records.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';
do $$ begin
  if to_regprocedure('private.lock_planning_owner(uuid)') is null or to_regclass('public.savings_goals') is null then
    raise exception 'Apply the existing planning migration (20261215000000) first';
  end if;
end $$;

create or replace function public.delete_own_wallet(p_wallet_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare owner_id uuid:=auth.uid(); transaction_ids uuid[]; folder_ids uuid[];
begin
  if not private.is_verified_user() then
    raise exception 'Verified active account required' using errcode='42501';
  end if;
  -- Use the same lock order as allocations, purchases and normal transactions.
  perform private.lock_planning_owner(owner_id);
  perform 1 from public.profiles where user_id=owner_id for share;
  perform 1 from public.banks where id=p_wallet_id and user_id=owner_id for update;
  if not found then raise exception 'Wallet unavailable' using errcode='42501'; end if;

  select array_agg(transaction_id) into transaction_ids from public.transactions
    where user_id=owner_id and bank_id=p_wallet_id;
  select array_agg(id) into folder_ids from public.folders
    where user_id=owner_id and bank_id=p_wallet_id;

  -- Remove child links first. No checks, RLS policies or triggers are disabled.
  -- Once these goals and schedules are removed, their reservation/linked-expense
  -- guards no longer prevent removal of the selected wallet's transactions.
  delete from public.notifications n where n.user_id=owner_id and (
    n.goal_id in (select g.id from public.savings_goals g where g.user_id=owner_id and g.bank_id=p_wallet_id)
    or n.occurrence_id in (select p.id from public.payment_occurrences p where p.user_id=owner_id and p.bank_id=p_wallet_id));
  delete from public.payment_occurrences where user_id=owner_id and bank_id=p_wallet_id;
  delete from public.recurring_payments where user_id=owner_id and bank_id=p_wallet_id;
  delete from public.goal_allocations where user_id=owner_id and bank_id=p_wallet_id;
  delete from public.savings_goals where user_id=owner_id and bank_id=p_wallet_id;
  delete from public.transactions where user_id=owner_id and bank_id=p_wallet_id;
  delete from public.folders where user_id=owner_id and bank_id=p_wallet_id;
  delete from public.banks where user_id=owner_id and id=p_wallet_id;
  delete from public.activity_logs where user_id=owner_id and (
    (entity_type='banks' and entity_id=p_wallet_id)
    or (entity_type='transactions' and entity_id=any(transaction_ids))
    or (entity_type='folders' and entity_id=any(folder_ids)));
end $$;
revoke all on function public.delete_own_wallet(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_own_wallet(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
