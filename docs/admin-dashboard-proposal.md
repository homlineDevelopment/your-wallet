# Ente Bank admin dashboard — archived proposal

**Approved and implemented.** This document records the original proposal.
Use [the implementation and rollout guide](admin-dashboard.md) and the finalized
`supabase/migrations/20261209020000_admin_controls.sql`, not the superseded
proposal SQL or the original rollout wording below. The final implementation
also adds a database guard for the last active administrator and a caller-only
access-state function for controlled suspension messages. No live SQL was applied.

**No cloud database changes or dashboard implementation are authorized by this
proposal.** The candidate SQL lives in
`supabase/proposals/20261209020000_admin_controls.sql`, outside the migration
directory to avoid accidental application. It is tested only in a disposable
local PostgreSQL instance. After approval, move the reviewed file into
`supabase/migrations/` and apply it once as `postgres` in staging first.

## Inspection and the Halwa Bazzar approach

Reviewed Ente Bank's auth actions, role guard, profile recovery, session-cookie
clients/proxy, rate limiter, schema migrations and financial RLS predicates.
Reviewed the neighboring `HALWA BAZAAR` project's common username/email login,
database-backed role/status checks in `backend/accounts/authentication.py`, and
its ADMIN-only account-status operation. That project uses Django/custom JWT
sessions. Ente Bank will retain Supabase Auth/SSR and its current email
verification and Redis-backed rate limiting instead of copying those systems.

Ente Bank already has:

- `/login`, supporting username or email and password, with no role selector.
- Public signup with allowlisted metadata and USER-only role initialization.
- A protected `public.account_roles` table and private SQL-only admin assignment.
- USER → `/dashboard`; ADMIN → `/admin/dashboard` after login.
- A server-guarded temporary admin page and the existing working logout action.
- Owner-only RLS on profiles, banks, folders, categories, transactions and
  financial activity logs. Those policies share `private.is_verified_user()`.

Missing: account suspension, admin audit history, limited platform queries and
the full admin UI. The checked-in schema is the design baseline. Live catalog
access is not available in this workspace, so staging must confirm it matches
the applied migrations before rollout. Do not rerun the existing roles migration.

## Proposed schema changes

| Object | Proposed change | Access |
| --- | --- | --- |
| `account_roles.status` | Required `ACTIVE` or `SUSPENDED`, default `ACTIVE`; existing roles are preserved | Own verified ACTIVE account can read; no direct API writes |
| `admin_activity_log` | New table: UUID, actor UID/source, target UID, action, previous/new role or status, reason, timestamp | RLS enabled; no direct API grants; guarded history function only |
| `private.is_verified_user()` | Preserve verified/non-anonymous checks and additionally require current status ACTIVE | Existing owner RLS policies continue using it |
| `private.is_active_admin()` | Check live Auth identity plus ADMIN and ACTIVE in the database | Private authorization helper; not an elevation RPC |
| Account-control audit trigger | Append role/status changes atomically, including trusted SQL provisioning | No client execution or direct log-write privilege |
| `private.set_account_role()` | Keep its private SQL-only signature; also require ACTIVE for promotion | `postgres` only; role changes become audited |

No new role system or password storage is introduced. No bank/transaction data
is migrated or changed. Existing RLS policy definitions and owner checks remain
intact; their shared verification predicate gains the suspension check. The
existing signup trigger still writes USER, while the new column defaults ACTIVE,
regardless of any client-supplied role/status metadata.

The audit stores only administrative control changes, not financial content,
passwords, tokens, or balance/earnings snapshots. Normal application clients,
including ADMIN clients, cannot edit/delete audit rows. Trusted database owners
can maintain the database; this is not an external tamper-proof audit service.
Actor/target UUIDs are retained without Auth foreign keys so deleting an Auth
account cannot erase the history. SQL actions are labeled SQL with no invented
application actor; application actions derive the actor from `auth.uid()`.

## Proposed restricted database operations

All public functions deny callers unless the live identity is verified,
non-anonymous, ADMIN and ACTIVE. They use fixed SQL, fully qualified names, an
empty search path, and explicit execution grants. Anonymous and service-role
execution is revoked. Future Next.js operations will call them with the current
user's session, not the privileged Supabase secret key.

| Function | Permitted output/change |
| --- | --- |
| `admin_platform_overview()` | Platform-wide registered/active/suspended account counts, total bank count and total transaction count |
| `admin_registration_growth()` | Monthly registration counts for the last 12 calendar months, including zero months, in Asia/Kolkata |
| `admin_list_users(search,status,role,limit,offset)` | Paginated identity/account fields only: UID, name, username, email, role, status, registration time and verification flag |
| `admin_set_user_status(uid,status,reason)` | Activate/suspend USER accounts only; reason required; change and audit commit atomically |
| `admin_activity_history(limit,offset)` | Paginated administrative role/status history |

No operation returns transaction descriptions, amounts, balances, earnings,
financial activity logs, or per-user financial totals. No broad admin SELECT
policy is added to any financial table. There is no dashboard operation to
change roles, suspend another ADMIN, or suspend the caller. Administrator
provisioning/recovery remains a trusted SQL operation. Retrying an unchanged
status does not create a duplicate audit entry.

Metrics have fixed meanings:

- Registered users: current non-anonymous Auth accounts, including admins and
  accounts awaiting email confirmation. Deleted accounts no longer appear.
- ACTIVE/SUSPENDED describes account authorization, not recent sign-in activity.
- Total banks includes archived banks.
- Total transactions includes retained soft-deleted transaction rows. Label this
  explicitly in the UI; it is a platform usage count, not a monetary total.
- Growth counts current non-anonymous Auth identities by registration month,
  not historical registrations for identities already deleted.
- Search is a bounded literal substring of email/name/username, with validated
  role/status filters, at most 100 rows per page and deterministic ordering.

## Suspension and existing sessions

Suspension does not rely on frontend state, cookies being cleared, JWT expiry,
or a Supabase Auth ban. The current database status is part of the predicate
used by every financial RLS policy. After suspension commits, subsequent
requests using an already-issued session cannot read or write protected rows.
The admin functions independently require ACTIVE and ADMIN as well.

After approval, update the server auth guards and login/profile-completion
paths to deny inactive accounts with a controlled access-denied message instead
of a generic render error. Missing/unreadable account-control rows deny access.
Do not cache role/status across requests. A suspended account's role row is
hidden by its existing RLS policy; failure to read it must never default to USER.
Logout must remain available without requiring an active account.

Requests already executing before suspension can finish under their database
snapshot, and data already delivered cannot be recalled from a browser. Valid
Auth tokens may still call provider-level Auth operations until expiry; the
proposed enforcement protects Ente Bank pages, operations and its Data API
tables. The app currently uses no financial Realtime subscriptions or Storage
policy, so neither is changed. Any future such feature needs its own suspension
enforcement. Supabase also documents that bans alone do not revoke already-issued
JWTs: [user management](https://supabase.com/docs/guides/auth/managing-user-data).

## Dashboard implementation after approval

Keep the existing dark background, zinc typography, font setup and restrained
emerald/rose status colors. Build a responsive admin shell with Overview, Users,
Activity and Settings sections; use a compact navigation drawer on small screens.
No user-facing financial screens or labels change.

- **Overview:** real platform count cards plus the 12-month registration chart.
- **Users:** debounced search, role/status filters, pagination and verification
  badges. Activation/suspension requires a reason and an explicit confirmation.
  UI controls for ADMIN/self status changes are unavailable, and SQL rejects them.
- **Activity:** paginated role/status changes with actor/source, target, reason
  and timestamp. No editable audit rows or financial activity feed.
- **Settings:** current admin's own profile and Auth account settings through
  existing verified Supabase flows. No role editing, other-user credentials or
  access to financial records. Password/email changes retain verification and
  reauthentication requirements; no new credentials are stored in the app.
- **Logout:** reuse the existing action and button.

Every admin page, Server Action and Route Handler must enforce the current
server-side admin guard. The SQL functions check again, including direct RPC
calls that bypass Next.js. Read-only requests do not mutate account status.
Use private/no-store responses and retain session-refresh headers. Preserve the
login/register limiter and use separate limits for future admin reads and
mutations rather than consuming login retry buckets. No broad secret-key data
client will be added to the admin dashboard.

## First admin: trusted private assignment

The existing role migration is already available and must not be rerun. Public
signup always creates USER; promotion is a separate trusted private operation.

1. Choose an existing verified account controlled by the intended administrator.
   If none exists, create the designated identity through the existing signup,
   verify its email and finish profile setup. It remains USER until a trusted
   project operator performs the steps below. There is no public admin signup.
2. Open the correct Supabase project → Authentication → Users, locate the
   intended email and copy its exact User UID. Confirm email ownership and
   verification before continuing.
3. As `postgres` in SQL Editor, replace the zero UUID below and inspect the
   intended identity. Before this proposal is applied, omit `r.status`.

   ```sql
   select u.id, u.email, u.email_confirmed_at, u.is_anonymous, r.role, r.status
   from auth.users u join public.account_roles r on r.user_id = u.id
   where u.id = '00000000-0000-0000-0000-000000000000'::uuid;
   ```

4. **Only after approval and migration application**, promote the same verified
   ACTIVE identity. Keep the UID consistent throughout:

   ```sql
   begin;
   select private.set_account_role(
     '00000000-0000-0000-0000-000000000000'::uuid, 'ADMIN'
   );
   select user_id, role, status from public.account_roles
   where user_id = '00000000-0000-0000-0000-000000000000'::uuid;
   commit;
   ```

   This change is audited by the proposed trigger. No application endpoint can
   execute the private role assignment function. Never expose the private schema,
   grant that function to API roles or put passwords/keys into SQL/source/chat.
5. Log out and use the common `/login` page with the same username/email and
   password. ADMIN goes to `/admin/dashboard`; normal USER accounts keep their
   existing dashboard. Existing admins remain ADMIN during this migration.

Trusted recovery: an operator may reactivate a mistakenly suspended admin with
`update public.account_roles set status = 'ACTIVE' where user_id = <verified UID>`
in SQL Editor; the trigger audits it. Demotion uses the private role function
with USER. Check that another trusted active admin remains before demoting one.

## Proposed rollout and validation

After explicit approval:

1. Confirm the live schema/grants match the existing migrations and retain a
   database backup. Confirm at least one controlled admin identity.
2. Move the approved proposal into migrations and apply once in staging as
   `postgres`, in its full transaction. Do not apply or rerun earlier migrations.
3. Implement the dashboard and coordinated server status guards in a staging
   release. Test real Supabase Auth cookies, direct PostgREST/RPC calls and UI.
4. Verify USER/ADMIN redirects; deny signed-out/unverified/anonymous/USER admin
   access; test forged role/status metadata, role editing attempts, suspension
   with an existing session, reactivation, audit attribution and failed writes.
5. Run lint, TypeScript, production build and all tests. Confirm existing
   financial records and user UI remain unchanged. Then approve production rollout.

The proposal's local test is
`node --test tests/admin-controls-proposal.test.mjs`. It executes the actual
candidate SQL in PGlite, checks unchanged financial rows and policy definitions,
tests count/search outputs and direct financial isolation, rejects ordinary
users' admin calls and role/status writes, and verifies old-session suspension,
reactivation, append-only auditing and USER/ACTIVE signup defaults.

That test is not hosted Supabase/PostgREST/browser end-to-end validation. No
dashboard, application guard change, cloud migration, admin promotion, commit
or push has been performed for this proposal.

Function hardening follows [Supabase database function guidance](https://supabase.com/docs/guides/database/functions)
and [RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security).
