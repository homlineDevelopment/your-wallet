-- Run as postgres to repair accounts created before immediate profile setup.
-- Idempotent: only inserts missing profiles with valid saved registration names.
-- Does not overwrite profiles, passwords, roles, wallets or transaction records.
begin;
insert into public.profiles (user_id, full_name, username)
select u.id, btrim(u.raw_user_meta_data->>'full_name'),
  'u' || left(replace(u.id::text, '-', ''), 29)
from auth.users u
where u.email_confirmed_at is not null
  and not coalesce(u.is_anonymous, false)
  and jsonb_typeof(u.raw_user_meta_data->'full_name') = 'string'
  and char_length(btrim(u.raw_user_meta_data->>'full_name')) between 2 and 120
  and not exists (select 1 from public.profiles p where p.user_id = u.id)
on conflict (user_id) do nothing;
commit;
