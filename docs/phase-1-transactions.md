# Phase 1 bank transactions

Open a bank from `/dashboard`. The selected bank and history page are represented by `?bank=<uuid>&page=<number>`; Summary uses `&tab=summary`.

## Behaviour

- Add Money creates Income; Add Expense creates Expense. Each form requests activity, INR amount and transaction date. New records use payment method Other; folders/categories are not required. Editing these three fields preserves existing type, payment method, notes and folder/category associations.
- Amounts are validated as decimal strings before database coercion. Reads cast `amount::text`; calculations use integer paise and formatted totals remain exact. Floating point is used only for SVG positions/compact axis labels.
- Available balance is all recorded income minus all recorded expenses. Total recorded earnings means recorded income, not profit or an estimate of unrecorded lifetime earnings. Expenses may exceed income, producing a negative balance.
- Monthly figures use calendar months and Asia/Kolkata dates. Future and impossible dates are rejected by the application and existing database constraints.
- Transaction history has 10 records per page, newest transaction date first, then creation time and ID. An out-of-range page is clamped after deletion.
- Every successful mutation invalidates and refreshes the current bank data. Failed reads show unavailable totals rather than zeros or partial figures. Refresh also picks up changes made in another browser; no Realtime subscription is introduced.
- Every financial read scans all active bank records in cursor-based batches, including beyond the API row cap. The history sent to the browser is paginated; financial calculations include every fetched record. At much larger volumes, an RLS-safe database report function would reduce this scan cost. Batched reads are not a single database snapshot across simultaneous changes in other sessions; refresh reconciles such changes.
- Monthly candles open at the preceding month's closing balance. Their high/low include the opening and each subsequent transaction balance. Idle months carry the balance forward. 6M and 1Y include the current month plus the previous 5/11 months; ALL begins with the earliest recorded month. Earlier balances are retained when filtering. Date-only transactions cannot reproduce actual intraday bank movements: ties use creation time and ID.
- Optional age earnings use an assumed birthday derived from the saved age and its reference date. February 29 is clamped to February 28 in a non-leap birth year. Income before that assumed birthday is labelled age unavailable, so grouped amounts still reconcile with total recorded income. No actual date of birth is stored.

## Security and retries

Existing verified-email Auth, session proxy, grants, RLS, composite foreign keys, financial checks and audit triggers remain unchanged. Server actions independently verify the authenticated owner and active bank. No service-role client is used for financial operations. Reads and writes explicitly scope both user and bank.

Creates reuse one browser-generated UUID on retry. A conflicting ID succeeds only when the existing active record in the same owner's bank matches the submitted financial fields. Edits and soft deletions use `updated_at` as a compare-and-swap guard. Stale edits fail instead of overwriting newer data. Deletion updates `deleted_at`; no hard-delete is issued. Existing database triggers stamp timestamps and audit events.

## Checks

Run:

```sh
npm run lint
npx tsc --noEmit --incremental false
node --test tests/auth.test.mjs tests/banks.test.mjs tests/finance.test.mjs
npm run build
```

The finance tests use isolated in-memory API fixtures. They verify mutation lifecycles, ownership scoping, stale updates, retries, raw precision, >1,000-row reports under smaller API caps, pagination, date boundaries, monthly OHLC, idle months and estimated age reconciliation. They do not replace authenticated Supabase RLS integration tests.

A read-only check against the configured cloud API confirmed that anonymous bank and transaction reads are denied. No cloud financial records were added or changed during automated verification.

For signed-in acceptance, use `npm run dev`, sign in, open a bank, and record legitimate income/expenses. Check totals, edit a record, confirm a soft deletion, navigate history pages and compare Summary filters. A second account must not open the first user's bank URL or mutate its records. Signed-in cloud mutation verification remains manual because the agent browser has no authenticated session.
