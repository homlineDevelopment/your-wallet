# Roles and the first administrator

For the full dashboard, account status, last-admin protection and the latest
migration/first-admin instructions, use [the admin dashboard guide](admin-dashboard.md).
The text below describes the original role-only rollout.

## Design

`public.account_roles` is the authoritative source for the application roles
`USER` and `ADMIN`. The Supabase JWT's built-in database role remains
`authenticated` for both. Auth user metadata and signup/login inputs never
authorize admin access.

The migration backfills **every existing Auth account as USER**. A small
`auth.users` insert trigger creates USER rows for new accounts, even when
signup metadata requests ADMIN. The trigger only inserts a role row; existing
email verification, profile creation and financial seeding are preserved.

Verified signed-in accounts can read only their own role through RLS. Anonymous
clients cannot read roles. API roles have no INSERT, UPDATE, DELETE or TRUNCATE
privileges on this table. This includes `service_role`; trusted role changes
are deliberately restricted to SQL Editor's `postgres` role. Existing financial
tables, grants and policies are unchanged. ADMIN does not grant cross-account
access to financial records.

Both roles use `/login` with the existing username/email and password flow:

- USER goes to `/dashboard` (or existing profile completion if necessary).
- ADMIN goes to `/admin/dashboard`.
- Visiting `/dashboard` as ADMIN also redirects to `/admin/dashboard`.
- Unauthenticated, unverified and anonymous visitors to admin routes go to
  `/login`; authenticated USER accounts go to `/dashboard`.
- A role read failure or missing/invalid role row denies access. There is no
  permissive fallback and no shared role cache.

`src/lib/auth/roles.ts` exports `requireAdmin()`. The admin layout and dashboard
page both enforce it. **Every future admin Server Action and Route Handler must
call it before reading privileged data or making a change**; layouts alone do
not secure these entry points. No admin mutation endpoint or full dashboard is
introduced by this change. The existing logout action and button are reused.

## Apply the migration first

1. Confirm you are in the correct Supabase project. Test the migration and the
   rollback-only security checks in staging before applying it to production.
2. The existing core, banks and username-lookup migrations must already have
   been applied. Do not rerun previously applied migrations. This migration
   relies on the existing `private.is_verified_user()` function.
3. In **SQL Editor**, select the trusted `postgres` role. Run the complete file
   `supabase/migrations/20261209010000_account_roles.sql` once, including BEGIN
   and COMMIT. It briefly locks Auth inserts while installing the default role
   trigger and backfilling existing accounts atomically.
4. Verify the backfill and permissions:

   ```sql
   select role, count(*) from public.account_roles group by role;
   -- Immediately after migration: USER only.

   select count(*) as auth_accounts_without_role
   from auth.users u left join public.account_roles r on r.user_id = u.id
   where r.user_id is null;
   -- Expected: 0.

   select
     has_any_column_privilege('authenticated', 'public.account_roles', 'UPDATE') as client_role_update,
     has_any_column_privilege('authenticated', 'public.account_roles', 'INSERT') as client_role_insert,
     has_function_privilege('authenticated', 'private.set_account_role(uuid,text)', 'EXECUTE') as client_assignment_rpc;
   -- Expected: false, false, false.
   ```

5. Deploy/restart the application with this code after the migration succeeds.
   Deploying code first will deny login/dashboard access until the role table
   exists. Production authentication still requires the existing Redis rate
   limiter configuration described in `docs/authentication.md`.

## Create the first admin securely

1. Use the normal **Create Account** flow for the intended administrator with
   their own strong password. Verify the email and finish profile setup. This
   initially creates a normal USER and preserves username login. You can also
   promote an existing verified account. Do not create a password in SQL.
2. In Supabase **Authentication → Users**, find that exact account. Confirm
   ownership and email verification, then copy its **User UID**. Do not use an
   editable username or signup metadata to identify the privileged account.
3. As `postgres` in SQL Editor, verify that UID before promoting it. Replace the
   all-zero UUID below with the copied UID:

   ```sql
   select u.id, u.email, u.email_confirmed_at, u.is_anonymous, r.role
   from auth.users u join public.account_roles r on r.user_id = u.id
   where u.id = '00000000-0000-0000-0000-000000000000'::uuid;
   ```

   Proceed only when this returns exactly the intended verified, non-anonymous
   account. The zero UUID is a placeholder, not a built-in admin.

4. Run the trusted assignment in a transaction using the **same UID**:

   ```sql
   begin;
   select private.set_account_role(
     '00000000-0000-0000-0000-000000000000'::uuid, 'ADMIN'
   );
   select user_id, role from public.account_roles
   where user_id = '00000000-0000-0000-0000-000000000000'::uuid;
   commit;
   ```

   The function rejects unknown accounts, invalid roles, unverified accounts
   and anonymous accounts. It is SECURITY INVOKER, in the private schema, and
   has no execute grant for any API role. Do not grant it to `authenticated`,
   expose the private schema, or create a public wrapper RPC.

5. Log out, then sign in through the same `/login` page using either email or
   username and the existing password. Expect `/admin/dashboard`, **Welcome,
   Admin**, and a working Logout button. No admin credentials or keys belong in
   browser code, source control or chat.
6. Verify a normal USER cannot open `/admin/dashboard`, and a signed-out browser
   returns to `/login`. Verify ordinary USER banking still works.

To revoke access, run the same trusted function with `'USER'`. New server
requests read the database and deny admin access immediately; they do not wait
for a JWT role claim to expire. Already-rendered browser content disappears on
navigation/reload; this placeholder contains no sensitive administrative data.

## Validation and limitations

- `npm run lint`
- `npx tsc --noEmit`
- `npm run build`
- `node --test tests/*.test.mjs`

The database security test uses PGlite (embedded PostgreSQL) with minimal local
Supabase Auth fixtures, applies the actual migrations, tests restricted roles
and RLS, and runs the existing financial SQL security checks. The new standalone
`supabase/verification/account_roles_security_checks.sql` can also be run in a
staging Supabase SQL Editor with two verified test accounts; all changes roll
back. It does not promote any production account.

These local checks do not exercise hosted Supabase Auth email delivery, browser
cookies, or PostgREST deployment configuration. Complete the staging sign-in,
logout and direct-route checks above before production use. No cloud migration
or admin promotion is performed by creating these files.

References: [Supabase user management and Auth triggers](https://supabase.com/docs/guides/auth/managing-user-data),
[Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security),
[Supabase API keys and grants](https://supabase.com/docs/guides/getting-started/api-keys).
