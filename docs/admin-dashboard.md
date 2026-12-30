# Pockwall administration

The current dashboard at `/admin/dashboard` requires an active administrator.
The older setup notes below describe the original controls and audit functions.

- **User info** shows account totals and a searchable directory. Open **View details** to review identity information, request a password reset or confirm deletion. Administrator accounts remain protected.
- **User activity** shows regular users only. Each row contains a count of unarchived wallets, a count of their non-deleted transactions and the combined INR balance (income less expenses, including money reserved for savings). Wallet names, notes and individual transactions stay private. Select **Suspend** or **Reactivate**, enter a reason for the admin log and confirm the account. These controls use the existing admin status function.
- **Settings** edits only the signed-in administrator’s own profile and password.

## Wallet activity database change

`supabase/migrations/20261229000000_admin_wallet_activity.sql` adds a new admin-only aggregate read. It expands what administrators can see compared with the original identity-only directory. Review that access change before rollout. The migration uses the existing administrator check and paginated account listing. It grants no direct access to wallet or transaction tables.

Until the migration is installed, the activity screen reports missing setup. User info and settings work independently. To exercise the migration locally without touching Supabase, run `node --test tests/admin-controls.test.mjs tests/admin-data.test.mjs`. The database test uses an isolated in-memory PostgreSQL instance.

# Ente Bank admin dashboard

The full dashboard is implemented at `/admin/dashboard`. **No live database
changes have been applied. Apply the finalized SQL below before testing the
updated application:** login and page guards now require `current_account_access()`.

## Apply through Supabase SQL Editor

1. Open the correct Ente Bank Supabase project. Test in staging first and retain
   your normal database backup before a production schema change.
2. Confirm the existing core, banks, username-lookup and account-roles migrations
   have already succeeded. If `public.account_roles` already exists, do **not**
   rerun `20261209010000_account_roles.sql` or any earlier migration.
3. Open `supabase/migrations/20261209020000_admin_controls.sql` locally. In
   Supabase, choose **SQL Editor → New query**, with the trusted `postgres` role.
4. Paste the **entire finalized file**, from its opening comments and `begin;`
   through `commit;`, and click **Run once**. Do not use an earlier proposal copy.
   This adds account status, admin auditing, restricted RPCs and suspension/last-
   administrator guards. Existing roles and financial rows are retained.
5. On success, run the read-only
   `supabase/verification/admin_controls_inspection.sql` in SQL Editor. Both
   control/audit tables must have RLS; API roles must have no direct control/audit
   writes; the three control triggers must be enabled; every Auth account must
   have a control row. The migration notifies PostgREST to refresh its schema.
6. If a query fails, retain its exact error and run `rollback;` if the SQL Editor
   transaction remains aborted. Do not delete tables, bypass grants or rerun
   successful older migrations to work around it. The migration is atomic.
7. Restart/redeploy the updated app and refresh `/login`. In production, configure
   the existing `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`; auth and
   admin operations fail closed without shared rate-limit storage. No new key
   or permission expansion of the secret-key client is needed.

## Provision the first administrator privately

An existing ADMIN stays ADMIN. If you have not provisioned one:

1. Choose the intended administrator's verified Auth identity. If necessary,
   create the account through normal signup, verify its email and finish profile
   setup. Public signup creates USER/ACTIVE only; elevation is a separate trusted
   operation with no public registration flag or role selector.
2. In Supabase **Authentication → Users**, locate the exact account and copy its
   **User UID**. Confirm ownership and email verification.
3. As `postgres` in SQL Editor, replace the zero UUID consistently and check the
   identity before changing it:

   ```sql
   select u.id, u.email, u.email_confirmed_at, u.is_anonymous, r.role, r.status
   from auth.users u join public.account_roles r on r.user_id = u.id
   where u.id = '00000000-0000-0000-0000-000000000000'::uuid;
   ```

4. Only if the returned identity is the intended verified, non-anonymous ACTIVE
   account, run:

   ```sql
   begin;
   select private.set_account_role(
     '00000000-0000-0000-0000-000000000000'::uuid, 'ADMIN'
   );
   select user_id, role, status from public.account_roles
   where user_id = '00000000-0000-0000-0000-000000000000'::uuid;
   commit;
   ```

5. Log out and sign in at the normal `/login` page with the existing username or
   email and password. Expect `/admin/dashboard`. USER accounts still go to
   `/dashboard`. Never put passwords, API keys or access tokens in SQL or chat.

Role changes are audited. No dashboard endpoint can assign roles. Trusted
demotion uses the same private function with USER. A database trigger prevents
demoting, suspending or deleting the last active administrator, including SQL
changes. Control changes use a transaction-scoped advisory lock so competing
updates cannot both disable the remaining administrator. The normal dashboard
status operation manages USER accounts only and rejects the caller and all
ADMIN targets, so self-suspension is rejected both in the server action and RPC.

## Working dashboard sections

- **Overview:** current registered/active/suspended account counts, total banks,
  retained transaction count and a registration chart for the last 12 calendar
  months in Asia/Kolkata. A data failure shows unavailable state, never invented
  zeroes. The chart includes a text alternative and a data table.
- **Users:** literal name/username/email search, role/status filters and 20-row
  pages. Activate/suspend requires a confirmation dialog and a reason. Changes
  are applied atomically with their audit entry; repeating an unchanged status
  creates no duplicate event. Protected administrator accounts have no button.
- **Activity:** paginated role/status changes with actor UID or SQL source, target,
  old/new state, reason and time. Events are read only, not financial history.
- **Settings:** update the current admin's own name and username, view verified
  email, and change password after verifying the current password. Password
  updates recheck active ADMIN access after reauthentication and use Supabase
  Auth's password policy. If Supabase requires additional secure-password-change
  reauthentication, the operation returns a controlled error. Email and role
  changes remain private project-operator operations. Logout uses the existing
  local-session sign-out flow.

Navigation adapts between a desktop sidebar and compact mobile tabs. Lists and
charts scroll within their sections on narrow screens. Loading, empty, error,
retry and pending states are present; the financial interface is retained.

## Security and count definitions

Authorization uses a verified Supabase identity and the current database role
and status. The shared account-state RPC returns **only the caller's** role and
status, including a suspended caller's state so the application can show a clean
denial. Request-local React memoization deduplicates layout/page checks; no role
or status is cached across requests. Every admin Server Action and page checks
authorization, and each database RPC checks again for direct API callers.

Financial owner policies are unchanged. Their existing
`private.is_verified_user()` predicate now additionally requires ACTIVE.
After suspension commits, subsequent reads/writes using already-issued JWTs are
denied for all protected financial tables. Suspended app navigation goes to
`/account-unavailable`; logout remains available. Already-running requests or
data previously delivered cannot be recalled. Provider-level Auth requests can
remain valid until token expiry; Ente Bank data access does not depend on banning
the token. No financial Realtime/Storage functionality is introduced.

Admins do not receive broad financial SELECT policies or service-role clients.
Aggregate functions return fixed counts; user-directory output contains only
identity/account-management fields. No operation exposes transaction content,
balances, amounts, earnings or per-user financial aggregates. Explicit DTO
allowlists prevent extra database fields from being serialized to the UI.

Registered account counts exclude anonymous identities, include ADMIN and
unverified accounts, and describe current identities rather than deleted Auth
accounts. ACTIVE is an access status, not a recent-activity metric. Bank totals
include archived banks; transaction totals include retained soft-deleted rows.
Registration growth groups current identities by original registration month.
Audit history starts at this migration; old events are not fabricated.

API roles cannot directly insert/update/delete/truncate account controls or edit
audit rows. Definer functions have an empty search path and narrow execution
grants; all application actors come from `auth.uid()`. SQL changes are labeled
SQL. Audit IDs survive Auth account removal; trusted database owners retain
normal maintenance powers, so this is not an externally immutable log.

Login and registration budgets remain unchanged. Admin reads have separate
240-per-identity/600-per-IP one-minute budgets; changes have 20/60 per minute;
password reauthentication has its own 8-per-identity/40-per-IP 15-minute bucket.
The existing trusted-proxy IP configuration and fail-closed production behavior
remain. Direct RPC calls still enforce database authorization; Next.js request
limits apply to application entry points, not arbitrary PostgREST calls.

## Manual acceptance testing (staging)

1. **Setup:** apply/inspect the migration. Prepare a verified ADMIN, a second
   verified ADMIN and at least two USER test identities in separate browsers.
   Retain one USER session before performing suspension tests.
2. **Login:** sign in as each role using email and then username. Confirm the
   correct dashboard. Test wrong passwords, unverified and anonymous identities.
   Direct `/admin/dashboard` access by USER redirects to `/dashboard`; signed-out
   access redirects to `/login`. Logout and refresh must not reveal admin data.
3. **Real statistics:** register a new USER and verify totals/growth update on
   Refresh. Create a bank and transaction in a USER browser; confirm platform
   counts update without exposing their amounts. Delete a transaction and confirm
   the labeled retained-record count stays consistent with its definition.
4. **Directory:** search name/email/username, combine role/status filters, page
   through results, reset filters and test zero results. Check unverified accounts
   have the correct badge. Query parameters must not cause unbounded reads.
5. **Suspension:** choose a USER, confirm with a reason, and inspect Activity.
   In the USER browser with its preexisting session, refresh/navigate and attempt
   a financial write. Expect denial and no data change. Direct user-token API
   reads return no protected rows; API writes fail. Reactivate and confirm that
   the records are preserved and accessible again.
6. **Safety:** confirm no status button for self/ADMIN accounts. Tampered Server
   Action or direct RPC requests targeting self or another ADMIN must fail.
   In a disposable staging transaction, test SQL attempts to demote/suspend the
   last active administrator; expect `Cannot disable the last active administrator`.
   Roll back. Test concurrent control changes in two staging SQL sessions: a
   second change waits for the first transaction and must not remove the last
   eligible ADMIN after the first commits.
7. **API/privacy:** with a normal user's JWT, call every admin RPC: all must deny
   access. Try direct role/status writes, audit writes/deletes and forged signup
   metadata requesting ADMIN; reject writes and retain USER/ACTIVE defaults.
   With an ADMIN JWT, direct other-user financial SELECT must remain isolated.
   Inspect browser network responses for absence of monetary values or keys.
8. **Audit:** verify actor, target, reason and India-time timestamp. Repeat a
   completed status change and confirm it does not add an event. A trusted SQL
   role change should be recorded as SQL. Failed mutations must not create events.
9. **Settings:** change your own name/username, then verify username login. Try a
   taken username, wrong current password, weak/mismatched new password and valid
   password change. Confirm no other account or role can be modified. Use a test
   account and retain a recovery path before changing credentials.
10. **States/mobile:** check 360px, tablet and desktop layouts, keyboard navigation,
    confirmation cancel/Escape, focus, password visibility and chart text data.
    Throttle/block a request to inspect loading, retry and error states. No mock
    totals should appear on a failed fetch. Verify production Redis configuration.
11. **Regression:** repeat normal USER bank creation, income, expense, edit,
    soft-delete, history pagination, summary and logout. Financial precision,
    owner isolation, verification and existing appearance must remain intact.

## Automated validation

Implementation validation passed: lint, TypeScript, production build, 56 tests,
and signed-out production HTTP checks for both admin and normal dashboard routes.
The final build rerun used an isolated `.next-admin-build` directory because
OneDrive marked an existing `.next` directory as a reparse point and Next.js
could not unlink it (`EPERM`). The normal Next.js and TypeScript configurations
were restored afterward. If your own build encounters the same filesystem issue,
build from a workspace outside OneDrive rather than changing security controls.

Run `npm run lint`, `npx tsc --noEmit`, `npm run build` and
`node --test tests/*.test.mjs`.

Tests cover server authorization, USER/ADMIN login and suspension routing,
reauthentication, mutation allowlists, rate-limit isolation, DTO privacy, existing
financial behavior and the actual migrations executed in isolated PGlite
PostgreSQL. The database tests cover old-session RLS denial, reactivation, direct
RPC denial, auditing, signup defaults and last-admin UPDATE/DELETE protection.
No live migration, real password change or cloud user mutation is run by tests.
Hosted Supabase/PostgREST, concurrent hosted transactions and visual browser
acceptance remain the manual staging checks above.
