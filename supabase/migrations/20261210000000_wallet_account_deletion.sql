-- Apply manually as postgres AFTER all five existing migrations. Run once.
-- Enables explicit permanent deletion; does not delete any existing data on apply.
begin;

create function public.delete_own_wallet(p_wallet_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare owner_id uuid := auth.uid(); removed_ids uuid[];
begin
  if not private.is_verified_user() then
    raise exception 'Verified active account required' using errcode = '42501';
  end if;
  perform 1 from public.profiles where user_id = owner_id for share;
  perform 1 from public.banks where id = p_wallet_id and user_id = owner_id for update;
  if not found then raise exception 'Wallet unavailable' using errcode = '42501'; end if;
  select array_agg(id) into removed_ids from (
    select transaction_id as id from public.transactions where user_id = owner_id and bank_id = p_wallet_id
    union all select id from public.folders where user_id = owner_id and bank_id = p_wallet_id
    union all select p_wallet_id
  ) records;
  delete from public.transactions where user_id = owner_id and bank_id = p_wallet_id;
  delete from public.folders where user_id = owner_id and bank_id = p_wallet_id;
  delete from public.banks where user_id = owner_id and id = p_wallet_id;
  delete from public.activity_logs where user_id = owner_id and entity_id = any(removed_ids);
end;
$$;
revoke all on function public.delete_own_wallet(uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_own_wallet(uuid) to authenticated;

create function public.admin_user_count()
returns bigint language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_active_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  return (select count(*) from auth.users where not coalesce(is_anonymous, false));
end;
$$;

-- Resolve targets with live authorization and canonical email, never browser data.
create function public.admin_account_target(p_user_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare target_email text;
begin
  if not private.is_active_admin() or p_user_id = auth.uid() then
    raise exception 'Admin access to another user required' using errcode = '42501';
  end if;
  select u.email into target_email from auth.users u join public.account_roles r on r.user_id = u.id
    where u.id = p_user_id and r.role = 'USER' and not coalesce(u.is_anonymous, false);
  if not found then raise exception 'Only USER accounts can be managed' using errcode = '42501'; end if;
  return target_email;
end;
$$;
revoke all on function public.admin_user_count(), public.admin_account_target(uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_user_count(), public.admin_account_target(uuid) to authenticated;

-- Supabase Auth's server-only deleteUser API deletes auth.users. Clean up its
-- RESTRICT-linked application records in the SAME transaction, or roll back all.
-- Role changes and account deletion share a lock; a promoted ADMIN is protected
-- even if its role changed after the server's target check.
create function private.cleanup_deleted_account()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(829031, 1);
  if exists (select 1 from public.account_roles where user_id = old.id and role = 'ADMIN') then
    raise exception 'Administrator accounts are protected; demote through trusted SQL first' using errcode = '42501';
  end if;
  perform 1 from public.profiles where user_id = old.id for update;
  delete from public.transactions where user_id = old.id;
  delete from public.folders where user_id = old.id;
  delete from public.banks where user_id = old.id;
  delete from public.categories where user_id = old.id;
  delete from public.activity_logs where user_id = old.id;
  delete from public.profiles where user_id = old.id;
  return old;
end;
$$;
revoke all on function private.cleanup_deleted_account() from public, anon, authenticated, service_role;
create trigger cleanup_deleted_account before delete on auth.users
  for each row execute function private.cleanup_deleted_account();

comment on table public.banks is 'Private wallets. Permanent deletion is available only through the guarded owner function or Auth account cleanup.';
notify pgrst, 'reload schema';
commit;
