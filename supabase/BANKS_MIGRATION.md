# Apply the incremental banks migration

This step changes only the proposed database schema. No frontend, Auth provider,
SMTP, environment variable, rate limiter, password/session setting or protected
route is changed. The SQL has NOT been applied to your Supabase project.

## Files

- Migration: `migrations/20261208000000_banks_direct_transactions.sql`
- Read-only checks: `verification/banks_direct_inspection.sql`
- Optional staging security checks: `verification/banks_direct_security_checks.sql`

The original `20261207000000_phase_1_core.sql` and its verification files are
unchanged. Its old folder-only smoke test is for the old schema; use the new
bank-aware security checks AFTER this upgrade.

## Simple SQL Editor steps

1. Open the existing Supabase project, not a new project. Confirm the original
   five-table Phase 1 migration is already applied. Do NOT rerun it on a populated
   database. The upgrade checks prerequisites and stops if it finds schema drift.
2. Keep a backup/export of existing financial records before a schema upgrade.
   Save the counts/totals query below for comparison after applying.
3. Open **SQL Editor > New query**, paste the ENTIRE new migration, including
   BEGIN and COMMIT, and run it once using the default trusted postgres role.
   No secret key or database password is needed in these files.
4. Expect a successful transaction. Run `banks_direct_inspection.sql`: six
   RLS-enabled tables, sixteen owner policies, no anonymous financial access,
   no client hard deletes/log writes, all application triggers enabled, and zero
   ownership/mapping violations. Compare counts/totals with your saved results.
5. Optionally run the complete rollback-only security-check file in staging with
   two existing verified Auth test accounts. It uses authenticated/anon roles to
   exercise actual permissions; SQL Editor's normal admin role bypasses RLS.
   Expect PASS notices and ROLLBACK; no test fixtures should survive.

```sql
-- Save before upgrading and rerun afterward. Results must match.
select count(*) as transaction_count,
       count(*) filter (where deleted_at is not null) as soft_deleted_count,
       coalesce(sum(amount) filter (where transaction_type = 'Income'),0) as recorded_income,
       coalesce(sum(amount) filter (where transaction_type = 'Expense'),0) as recorded_expenses
from public.transactions;
select count(*) as folder_count from public.folders;
select count(*) as category_count from public.categories;
select count(*) as activity_log_count from public.activity_logs;
```

The script intentionally fails on a second application or unexpected existing
`banks` table; do not work around that by dropping tables or adding blanket
IF NOT EXISTS clauses. If it fails, the explicit transaction rolls back all
schema/data changes. If the SQL Editor session remains in a failed transaction,
run `ROLLBACK;` before retrying. A five-second lock timeout avoids waiting on busy
financial tables indefinitely; retry later if the only failure is lock timeout.
A two-minute statement timeout also fails safely on an unexpectedly large upgrade.

Manual SQL Editor execution does not record Supabase CLI migration history.
Reconcile migration history before introducing a future CLI/CI push workflow so
that the same SQL is not attempted twice. Do not edit an already-applied migration;
follow it with a new incremental migration if a change is needed.

## Exactly what changes

- Adds `banks`: private owner UUID, UUID primary key, name, created/updated times
  and nullable archive time. Bank names are trimmed and case-insensitively unique
  per user, including archived banks. These are financial workspaces, not real
  bank accounts. Users can create, rename, archive and restore their own banks.
- Each existing folder becomes a same-named bank using the same UUID in the NEW
  bank table. Original folder rows/IDs, names, timestamps and archive states stay
  intact. Each existing transaction is attached to that bank. No records are
  merged, renamed, deleted or reassigned to another owner. Users without folders
  do not get a fabricated bank; the later UI will ask them to create one.
- Adds `folders.bank_id` and backfills it, retaining legacy folders for Phase 2.
  Folder management is NOT implemented now. New folders, when supported later,
  must supply a bank. Existing owner-wide folder-name uniqueness remains for now;
  bank-specific folder naming can be introduced during Phase 2.
- Adds required `transactions.bank_id`, with an ownership-qualified bank FK.
  Makes `folder_id` and `category_id` nullable. Existing values are preserved.
  If a folder is supplied, its owner AND bank must match the transaction via a
  composite FK; a same-user folder from a different bank is also rejected.
- Sets the payment-method default to Other; does not rewrite existing methods.
- Adds optional profile `age_at_reference` (0-120 completed years) and
  `age_reference_date`. The server stamps the current Asia/Kolkata date whenever
  age is supplied. Ordinary name/username edits do not refresh that date. Clearing
  age clears both fields; clients cannot choose/spoof the reference date.
- Extends existing audit triggers to banks and profile age changes.
- Adds a bank-scoped history index, ordered by date, creation time and transaction
  UUID to support deterministic monthly running-balance/candlestick calculations.

## Safety and security

All DDL/backfill/grants happen in ONE transaction. Financial writes are locked
while relationships change. Four named application prepare/audit triggers on
folders/transactions are temporarily paused ONLY inside this transaction to avoid
rewriting timestamps or producing fake user-edit events for a metadata backfill.
They are re-enabled before COMMIT; rollback also restores their original state.
No Auth trigger or RLS policy is disabled, no replication-role bypass is used,
and FK/CHECK constraints remain active. Other application triggers are untouched.

The existing verified-owner predicate, Auth/confirmation flow, profiles RLS,
category seeding and SMTP configuration are not changed. Three bank policies are
added with explicit column-level API grants. Existing policies remain in place.

A record's bank and owner are immutable after creation. There is no direct DELETE
grant or policy. Archive a bank and soft-delete a transaction instead; both are
logged. Active transactions cannot be created, edited or restored in an archived
bank. Existing history remains readable/reportable; archiving a bank does not
itself delete transactions or erase their financial effect. A deleted transaction
must be restored before its financial details can be edited. Optional legacy
folder/category references still require active parents on assignment/restoration.

Exact numeric precision/range checks, positive amounts, finite non-future Indian
transaction dates, allowed types/methods, retry UUID protection and historical
ownership remain enforced. No balance or earnings total is stored.

The future frontend must generate one transaction UUID per submission, reuse it on
retry, supply bank_id and filter `deleted_at IS NULL` for ordinary reports. Direct
entries can omit folder/category/payment method. Optional age input must be
validated as a whole number in the future server action as well as by DB bounds.

## Estimated age analytics contract

Age belongs to the ACCOUNT OWNER and is shared across banks. A reported age A on
reference date R implies a birth-date range, not an exact birthday. Future UI can
choose a documented representative estimate (for example R minus A calendar years)
for grouping, but must mark the DOB and age earnings as estimated. Do not call this
verified DOB or silently import a development fallback birthday.

At the analytics step, group only recorded, non-deleted Income by age on the
TRANSACTION DATE, scoped to the chosen bank. Validate dates before the estimated
birth date separately instead of silently treating them as age zero. Handle
leap-day estimates explicitly. No forecasts or inferred historical income are
created by this migration.

## Validation boundary

Prepared and statically reviewed only. No SQL has been executed against Supabase
or a local PostgreSQL server while authoring these files. Runtime migration and
RLS acceptance checks still require application to staging/your project. The
current frontend will remain unchanged until the next approved implementation step.

This SQL extends Ente Bank's existing schema; it does not copy the reference
repository's schema or change our protected authentication to its single-user
flow. Retain the reference's MIT notice when reusing its frontend/chart code in
later steps.

References: [PostgreSQL ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html),
[Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).
