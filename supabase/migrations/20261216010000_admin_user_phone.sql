-- Apply manually after 20261216000000_phone_password_login.sql.
-- Adds an admin-only paginated identity read. No existing data is changed.
begin;
set local lock_timeout='5s';

create function public.admin_list_users_with_phone(p_search text default '', p_status text default null,
  p_role text default null, p_limit integer default 25, p_offset integer default 0)
returns table (user_id uuid, full_name text, username text, email text, role text,
  status text, registered_at timestamptz, email_verified boolean, total_count bigint, phone text)
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.is_active_admin() then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  return query
    select u.*, p.phone from public.admin_list_users(p_search,p_status,p_role,p_limit,p_offset) u
      left join private.phone_login_identifiers p on p.user_id=u.user_id
    order by u.registered_at desc,u.user_id;
end $$;
revoke all on function public.admin_list_users_with_phone(text,text,text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.admin_list_users_with_phone(text,text,text,integer,integer) to authenticated;
notify pgrst,'reload schema';
commit;
