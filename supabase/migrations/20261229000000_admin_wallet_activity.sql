-- Local migration. Only aggregate current wallets for a bounded page of members.
begin;
set local lock_timeout = '5s';

create function public.admin_wallet_activity(p_search text default '', p_status text default null,
  p_limit integer default 20, p_offset integer default 0)
returns table (user_id uuid, full_name text, email text, status text, total_count bigint,
  wallet_count bigint, transaction_count bigint, balance text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_active_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  -- admin_list_users enforces the search, status, limit and offset bounds.
  return query
    select u.user_id, u.full_name, u.email, u.status, u.total_count,
           totals.wallets, totals.entries, round(totals.net, 2)::text
    from public.admin_list_users(p_search, p_status, 'USER', p_limit, p_offset) u
    cross join lateral (
      select count(distinct b.id) wallets, count(t.transaction_id) entries,
        coalesce(sum(case when t.transaction_type = 'Income' then t.amount else -t.amount end), 0) net
      from public.banks b
      left join public.transactions t on t.bank_id = b.id and t.user_id = b.user_id and t.deleted_at is null
      where b.user_id = u.user_id and b.archived_at is null
    ) totals
    order by u.registered_at desc, u.user_id;
end $$;
revoke all on function public.admin_wallet_activity(text,text,integer,integer) from public, anon, authenticated, service_role;
grant execute on function public.admin_wallet_activity(text,text,integer,integer) to authenticated;
notify pgrst, 'reload schema';
commit;
