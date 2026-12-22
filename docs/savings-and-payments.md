# Savings Goals, Payment Reminders and Notifications

Latest wallet deletion update: [Deleting funded wallets](delete-funded-wallets.md) allows an explicitly confirmed owner deletion to remove a funded wallet and all its linked savings/payment history. The additional `20261222000000` migration supersedes the earlier history-retention restriction described below.

## Delivery and activation

The Next.js application now has `/dashboard/goals`, `/dashboard/payments` and
`/dashboard/notifications`, authenticated navigation, an unread notification
bell, responsive forms/history views, and wallet reservation summaries. It uses
the existing Supabase project and Next.js Server Actions; there is no additional
backend, scheduler, SMS, push or email service. Public homepage components and
their responsive layout are unchanged.

The database changes are **not applied automatically to live Supabase**. Until
the reviewed SQL is applied, the new pages show a setup message. Existing wallet
and transaction features continue to work; reservation-dependent summaries show
unavailable rather than invented zeroes. The application detects the RPCs after
setup without requiring a feature flag.

Final SQL: [`20261215000000_goals_payments_notifications.sql`](../supabase/migrations/20261215000000_goals_payments_notifications.sql).

### Manual migration instructions

1. Confirm that the six previous migrations, through
   `20261210000000_wallet_account_deletion.sql`, are already applied. Do not rerun
   existing migrations. Take the project's normal database backup and review the
   complete new SQL, particularly transaction guards and account cleanup.
2. Test the complete new migration in a staging Supabase project containing the
   existing schema. It is also exercised by the isolated PGlite tests locally;
   those tests do not connect to any live database.
3. Open the intended Supabase project's SQL Editor as the database owner. Run
   the **entire** new SQL file once, including `begin` and `commit`. No other
   scripts or service keys are needed. Do not run individual fragments.
4. If the preflight or a lock/statement timeout fails, the transaction rolls
   back. Inspect the error and migration history before retrying the whole file.
   Do not remove checks or repeatedly apply a completed migration.
5. Verify the five new tables have RLS enabled and that the authenticated role
   has SELECT only on those tables. Public/anonymous/service roles do not get
   new table or RPC privileges. Mutation access is only through the explicit
   authenticated RPC allowlist, which verifies an active verified `USER`.
6. The migration reloads the PostgREST schema cache. Open Goals, Reminders and
   Notifications as a normal user. If the setup message persists, check that the
   SQL committed in the same project used by the deployed environment and that
   the cache reload completed. A schema-cache delay must not be bypassed by
   granting broad table access.
7. Perform the acceptance tests below before general use. Existing rows are not
   rewritten or deleted by the migration. After users have reservations/payment
   history, use forward fixes; dropping tables/guards would remove financial
   protections and history.

## Financial rules

- All stored monetary amounts use unscaled PostgreSQL `numeric` with positive,
  upper-bound and maximum-two-decimal constraints, rejecting rather than
  rounding extra precision. JavaScript calculations use integer `bigint` paise.
- Total wallet balance remains all live income minus live expenses. A goal's
  saved amount is its contributions minus withdrawals/releases. Reserved savings
  is the sum of non-cancelled goals' saved amounts in that wallet, including
  completed goals. Available balance is total balance minus reserved savings.
- Allocations and withdrawals are append-only history, never income/expense
  transactions. Contributions cannot exceed available funds; withdrawals cannot
  exceed the goal's saved funds. Cancellation appends a release and zeroes the
  reservation without deleting its history. Completion keeps funds reserved;
  withdrawal can reopen a completed goal.
- Remaining target is `max(target - saved, 0)`. Percentage is `saved / target ×
  100`, calculated to two decimal percentage places; the progress bar is capped
  at 100%. Monthly savings is remaining paise divided by the number of calendar
  months through the target month, **including the current month**, rounded up
  to the next paise. A past incomplete target is overdue; its suggestion is the
  full remainder due now. These are suggestions, not investment forecasts.
- An expense, income reduction, restoration of an expense, or income deletion
  that would leave less than the reserved amount is rejected in a database
  trigger. Release savings before making that change. Legacy negative balances
  with no reservations remain supported.
- Every financial write and reservation mutation uses the same owner-scoped
  advisory transaction lock. Statement triggers acquire it before ordinary row
  locks. Balance/reservation reads in the guard use fresh volatile snapshots.
  The check, allocation/history update, and payment expense/occurrence write are
  atomic. Different owners do not share a global financial lock.
- A wallet's ID cannot be changed on an existing goal or schedule. Active goals
  (including completed but still reserved goals) and non-cancelled schedules
  block archival. Cancel plans first. Any planning history blocks permanent
  wallet deletion, preserving its records. Account deletion is the explicit
  exception: new planning cleanup runs transactionally before existing account
  cleanup, while retaining the original protected-admin and audit rules.

## Recurrence and payment recording

- All business dates use Asia/Kolkata. Weekly dates use seven-day increments.
  Monthly/quarterly/yearly dates derive from the original anchor, clamping to the
  last valid day of the target month. Jan 31 returns to Mar 31 after February;
  a Feb 29 yearly anchor returns to Feb 29 in leap years.
- Reconciliation creates all missed occurrences through today and one pending
  future occurrence per active schedule. It never overwrites unpaid past dates
  and never creates an expense simply because an occurrence is due. Database
  uniqueness on schedule/date prevents duplicates on refresh and concurrent use.
- Editing a date/frequency replaces unpaid future projections while retaining
  due/overdue and paid history. Amount-only changes apply to newly generated
  occurrences; existing obligations retain their original amounts. The form
  explains this. Pausing stops generation; existing unpaid obligations remain.
  Resuming uses an explicitly chosen date on or after today and does not create
  obligations for the paused interval. Cancellation cancels future projections
  but retains due/overdue obligations, which can still be recorded as paid while
  their wallet is active.
- Mark as Paid requires confirmation of actual amount and date. One expense and
  the paid occurrence link are committed together. Stable request UUIDs and
  database uniqueness prevent repeated clicks/retries creating another expense.
  Recording a future-dated actual payment is rejected, though early payment of
  a future occurrence is allowed with today's or an earlier actual date.
- Existing matching expenses may be linked instead. Wallet, owner, amount,
  date, live status and Expense type must match. An expense can serve only one
  occurrence; there is no second deduction. Linked expense amount, date, type,
  bank and deletion status are immutable to avoid silently corrupting payment
  history; activity descriptions remain editable. A payment reversal/correction
  workflow is not part of this implementation.
- This application records financial activity. It does not execute payments.

## Notifications and access

Opening the authenticated app reconciles in the background without blocking the
wallet render. Planning pages reconcile with their data load. Returning to a
previously inactive browser tab refreshes reminders; there is no background job
when the app is closed. An occurrence becomes a notification within its chosen
0/1/3/7-day reminder window. The same notification transitions to due/overdue,
becoming unread on a state change, rather than accumulating duplicates.
Completion notifications are unique per goal. Mark-read and mark-all-read are
owner-scoped; the full notification view is paginated and links to relevant
goals/occurrences.

Application guards and database RPC/RLS checks both enforce live account access.
Suspended, unverified and anonymous accounts are denied. Administrators are
redirected to their existing dashboard and have no access to these private
planning tables or RPCs. No editable metadata or browser-supplied ownership is
trusted. The manual migration is the only rollout blocker; no phone login
changes are included.

## Manual acceptance tests

1. As user A, record income INR 1,000 in a wallet. Create a goal targeting INR
   500 with INR 200 initially saved. Confirm total 1,000, reserved 200, available
   800, and unchanged income/expense totals. Create another goal in the same
   wallet, then one in another wallet; reserves must stay bank-specific.
2. Add/withdraw contributions. Reach the target, confirm completed state and one
   unread notification; withdraw below target and confirm active state. Cancel a
   goal; confirm released reserves and complete retained history. Edit name,
   description, target and date. An incomplete past target must show overdue.
3. In two browsers signed in as A, simultaneously allocate more than the shared
   available amount to different goals. Only a valid combined allocation may
   commit. Repeat with an expense versus an allocation, and two concurrent
   expenses near the reserved threshold. Refresh to verify no over-allocation.
   These genuine multi-session races are staging acceptance checks, not claimed
   as reproduced by the single-connection local PGlite test.
4. With funds reserved, try spending too much, reducing/deleting an income, and
   restoring an expense that would breach reserves. Every path must reject and
   leave balances/history unchanged. Release the reservation and retry.
5. Create weekly/monthly/quarterly/yearly schedules and each reminder period.
   Test Jan 31 and Feb 29 anchors in staging. A schedule started months earlier
   must retain every missed unpaid date and one future projection after opening
   the app. Reload repeatedly; occurrence and notification counts stay stable.
6. Pause, resume with an explicit date, edit, and cancel schedules. Existing paid
   and due/overdue dates remain. No automatic expense appears. Verify upcoming,
   today, overdue and paid views and exact sums.
7. Mark a payment paid, confirming a different actual amount if appropriate.
   Confirm exactly one wallet expense and atomic occurrence update. Double-click,
   retry after a simulated dropped response, and submit from two tabs. Link a
   pre-existing matching expense and confirm the balance is not deducted twice.
   Wrong-wallet/owner/date/amount/type, deleted, and previously linked expenses
   must be rejected. A reserved-funds violation rolls back both records.
8. Attempt changing/deleting a linked paid expense. Its financial fields must be
   protected with a clear message. Verify notification read, mark-all-read,
   navigation, recurrence state changes and coming back after inactivity.
9. As user B, an administrator, a suspended user and an anonymous client, attempt
   direct table and RPC access to A's identifiers. Nothing private may be read
   or changed. Suspension must also block an already signed-in browser.
10. Active plans block archival. Cancel them, archive through the supported
    owner-scoped database interface, and verify no new allocation or payment
    expense can be created. Wallets with history cannot be permanently deleted.
    Account deletion in staging must clean its own planning rows and existing
    records atomically and preserve other users and administrative audit rows.
11. Test mobile, tablet and desktop: horizontally contained navigation, readable
    money values, modal focus/Escape behavior, loading/empty/error states and
    long names. Recheck the unchanged public homepage and email/username login.

## Files and verification

Created:

- `supabase/migrations/20261215000000_goals_payments_notifications.sql`
- `src/lib/planning/{types,calculations,validation,data}.ts`
- `src/app/dashboard/planning-actions.ts`
- `src/app/dashboard/{goals,payments,notifications}/{page,loading}.tsx`
- `src/components/planning/{PlanningProvider,PlanningNavigation,PlanningPage,PlanningWorkspace,PlanningDialog,NotificationList}.tsx`
- `tests/planning.test.mjs`, `tests/planning-database.test.mjs`, `tests/planning-ui.test.mjs`
- This guide.

Modified:

- `src/app/dashboard/layout.tsx` (shared notification/reservation context)
- `src/components/banks/BankHeader.tsx` (private tools navigation and bell)
- `src/components/finance/{BankWorkspace,FinancialCards}.tsx` (reservation summary)
- `src/app/dashboard/{transaction-actions,wallet-actions}.ts` (clear protection errors)
- `src/app/globals.css` (planning-select styles only)
- `tests/wallet-navigation.test.mjs` (planning context mock)

Run `npm run lint`, `npm run build` and `node --test tests/*.test.mjs`.
The planning tests exercise monetary precision, validation, action allowlisting,
missing-schema behavior and the real SQL migration in isolated PostgreSQL via
PGlite: reservations, rollback, duplicate prevention, recurrence, notification
transitions, RLS/role denial, archival and account cleanup. They never apply SQL
to live Supabase. Production activation and real multi-browser acceptance must
follow manual review/application of the migration.

Current limits: matching-expense selection shows up to 100 recent exact matches;
history and occurrences are paginated in the UI, while the private planning RPC
loads the owner's planning history as a complete snapshot. Exceptionally large
personal histories may need database-side pagination in a later iteration.

Implementation validation: 102 local tests passed (the 99-test complete suite
plus three new payment-confirmation/linking interaction tests), ESLint passed,
and the Next.js production build passed. Real components were visually reviewed
with fixture data in 390px and 1100px viewports. This fixture review is not a
claim of live Supabase CRUD acceptance; production activation and genuine
multi-browser race checks remain subject to the manual migration/staging steps.
