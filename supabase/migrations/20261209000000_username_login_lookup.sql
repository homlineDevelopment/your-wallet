-- The server-only username lookup needs these columns even when service_role
-- bypasses RLS: bypassing RLS does not bypass SQL column privileges.
begin;
grant usage on schema public to service_role;
grant select (user_id, username) on public.profiles to service_role;
commit;
