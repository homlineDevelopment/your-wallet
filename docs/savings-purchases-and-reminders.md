# Savings purchases and deadline reminders

Apply `supabase/migrations/20261219000000_savings_purchases_reminders.sql` manually once in the Supabase project connected to the live site, after the existing migrations. Review the entire file and use the normal database backup procedure. The migration does not change existing balances, allocations or expenses. It adds optional reminder fields, purchase links, the USED lifecycle state and guarded RPCs. Do not rerun old migrations or this migration after it has succeeded.

The frontend can be deployed before the migration. Existing savings operations continue to use their old RPC. The new purchase action and reminder setting appear only when the server advertises the new capability. Refresh the Goals page after applying the migration; the file reloads PostgREST's schema cache.

## Accounting

Saving reserves existing wallet funds. Total balance stays unchanged; available funds decrease. Withdrawing releases the reservation and creates no income. The Add savings dialog shows available funds from the existing page snapshot; the server checks the current amount under the existing per-owner transaction lock.

Use savings records a purchase the user already made elsewhere. The user confirms its activity, exact INR amount and date. One atomic transaction releases that amount from the selected goal, inserts one expense, and stores a negative PURCHASE allocation linked to that expense. The wallet total and reserved savings decrease together, so the available balance is not deducted twice. Amounts cannot exceed that goal's saved funds. Any remaining funds stay reserved; using the entire saved amount marks the goal USED and leaves history visible.

A stable request ID makes retries return the same expense. Reusing that ID with another payload fails. The existing owner lock serializes this operation with normal transactions, allocations and wallet archival. Linked expense details cannot be changed or deleted independently, because doing so would break the reservation/expense pairing. Account deletion retains its existing atomic cleanup path. Used goals no longer block archival. Explicit wallet deletion, including its planning history, is available after the additional update documented in [Deleting funded wallets](delete-funded-wallets.md).

Do not record the same purchase separately as an ordinary expense and then use savings: Use savings itself records the expense. Linking an already-recorded expense is not part of this change.

## Reminders and completion

Deadline reminders default to off. Users can opt into the target date, or 1, 3 or 7 days before it. In-app notifications reconcile through the existing overview request on page visits and refresh/focus events. They do not send email, SMS or push messages, and do not run a scheduler while the app is closed. Due and overdue changes re-open the existing notification; repeated reads do not duplicate it. Disabling reminders or completing, using or cancelling a goal retires its deadline alert. Completion replaces the deadline notice with a target-reached message.

The goal card displays a small target-reached message, rather than adding another dashboard tile. No new API round trips, external service or login checks are introduced.

## Verification

Tests use an isolated in-memory PostgreSQL instance, not the production database. They cover migration preservation, exact accounting, partial and full purchases, retries, invalid payloads, rollback, immutable expense links, owner/admin/anonymous/suspension denial, optional deadline transitions, notification deduplication and account cleanup. UI tests cover available-funds display, confirmation and duplicate clicks. Production use of the new purchase/reminder features remains dependent on manual application of the migration.
