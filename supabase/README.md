# Ente Bank Phase 1 database

This directory contains an unapplied, version-controlled PostgreSQL migration.
No cloud database changes are made by creating these files.

## Files

- `migrations/20261207000000_phase_1_core.sql`: the complete atomic migration.
- `verification/phase_1_inspection.sql`: read-only schema, grant and policy inspection.
- `verification/phase_1_security_checks.sql`: optional rollback-only role/constraint checks.

## Apply in Supabase SQL Editor

1. Open the intended Supabase project and choose **SQL Editor > New query**.
2. Confirm this project has no existing application tables named `profiles`,
   `folders`, `categories`, `transactions` or `activity_logs`. This is a fresh-schema
   migration, not an upgrade or an instruction to drop existing data.
3. Paste the entire migration, including `begin;` and `commit;`, into one query.
4. Run it once using the default trusted `postgres` role. This requires no secret
   key or database password in this repository. It creates exactly five tables,
   indexes, policies, triggers and four internal helper functions.
5. Run the complete read-only inspection file. Expect five RLS-enabled tables,
   thirteen policies, no anonymous table access, no client hard-delete privileges,
   and no client activity-log writes.
6. In a staging/test project with two verified, non-anonymous Auth test accounts,
   run the whole security-check file. It switches to `authenticated` and `anon`
   rather than relying on SQL Editor's RLS-bypassing admin role. All fixture data
   is rolled back. Expect PASS notices. If it stops on an error, run `rollback;`
   separately and investigate before using the database with live data.

Do not rerun the migration after a successful application. If it fails, its
explicit transaction prevents partial application; use `rollback;` if the SQL
Editor session remains in an aborted transaction. Investigate rather than adding
`IF NOT EXISTS` around conflicting tables or dropping objects.

Manual SQL Editor application does not update the Supabase CLI migration history.
When a CLI/CI migration workflow is introduced later, reconcile this migration's
history before pushing migrations; otherwise it may be attempted a second time.
No CLI installation or database push is part of this change.

## Schema and client contract

- `profiles.user_id` references `auth.users`; no password, email copy or custom
  session table is created. Enable email confirmation in Supabase Auth settings.
- A verified signed-in user explicitly inserts their profile with `full_name`
  and `username`. Profile creation is not attached to Auth signup: verification
  and Auth account creation are not coupled to application seeding failures.
- Usernames are trimmed/lowercased and limited to 3-30 ASCII letters, digits or
  underscores. Names such as `Alice` and `alice` identify the same username.
- The profile insert atomically seeds the predefined categories. There is no
  shared editable category catalogue and no category-type discriminator. Seeded
  and custom categories are equally user-owned and reusable across folders.
- Folders are created by the user. Folder types are exactly `Personal`,
  `Business`, `Family`, `Custom`. Category/folder names are trimmed and unique
  case-insensitively within the owner, including archived rows.
- Transaction types are exactly `Income`, `Expense`; payment methods are exactly
  `Cash`, `UPI`, `Bank Transfer`, `Card`, `Other`. GPay is recorded as UPI.
- Every financial row requires an existing profile. Clients may omit `user_id`
  and use its `auth.uid()` default. Spoofed owners are rejected by RLS.
- Generate a transaction UUID once per intended submission, using
  `crypto.randomUUID()` later in the application. Supply it as `transaction_id`
  and reuse it on every retry. There is deliberately no transaction-ID default.
- A retry with the same transaction UUID fails with SQLSTATE `23505`. Retrieve
  the owner-visible existing row and confirm the payload matches before treating
  it as an already-completed submission. Never use blind upsert or suppress all
  unique errors. New UUIDs represent distinct submissions, even if their values
  happen to match a previous legitimate purchase.
- Amount is exact `numeric` with checks for positivity, a value below
  10,000,000,000,000,000 INR, and no more than two fractional decimal places.
  NaN/infinities are rejected. Values such as `1.001` are rejected, not rounded.
  Even trailing precision such as `1.230` is rejected; send `1.23` instead.
  Integers and one-decimal values are valid and can display as two decimals.
- This deliberately avoids `numeric(18,2)`, which coerces/rounds input before a
  CHECK or row trigger can inspect it. The unconstrained numeric plus CHECK
  preserves incoming precision for validation. Do not pre-round inputs in an RPC
  or application before passing them to the database.
- `transaction_date` is a date, not an instant: its default and future-date
  validation use Asia/Kolkata explicitly, independent of the database session's
  timezone. Past dates are allowed; infinite dates are rejected. All money is INR.
- Creation and update timestamps are database-managed `timestamptz` values.
  Ownership, primary IDs and creation time cannot be changed by clients.

## Archiving, deletion and logs

- Direct hard DELETE is not granted to application users on any of the five tables.
- Set `folders.archived_at` / `categories.archived_at` to a non-null timestamp
  to archive; set back to null to restore. The trigger stamps the actual time.
- Set `transactions.deleted_at` non-null to soft-delete; set null to restore.
- Active transaction queries MUST include `deleted_at is null`. Owner SELECT
  policies deliberately include deleted/archived rows for recovery/history.
- Archived parents cannot receive new transactions, reassigned transactions or
  restored transactions. Restore the parents first. Existing history remains
  reportable when a folder/category is archived; existing records can still have
  notes/amounts corrected. Archiving does not erase their financial effect.
- Parent ownership checks acquire row locks to serialize against concurrent
  archiving. Composite foreign keys independently enforce matching ownership.
- Activity logs are appended in the SAME database transaction as the change.
  They cover profile creation/updates and folder/category/transaction changes,
  including archive, soft-delete and restore. No-op updates do not create logs.
- Log descriptions summarize actions; these columns do not reconstruct every
  previous field value, identify an admin actor separately, or log Auth login
  events. No passwords, tokens, notes or receipt URLs are copied into logs.
- Trusted database administrators can bypass RLS. There is no automatic account
  purge or Auth deletion cascade. A future deliberate account-deletion workflow
  must remove dependent financial rows, then logs, then profile and Auth user.
  Ordinary FK restrictions intentionally block accidental destructive deletion.

## Normalization and intentional exceptions

Profiles, folders and categories contain attributes dependent on their primary
keys; usernames are an alternate profile key. Category/folder business names are
unique only within their owner. No repeating lists or calculated totals are stored.
Transaction facts reference folders and categories rather than copying names.

With globally unique parent IDs, transaction `user_id` is intentionally redundant:
folder/category identity determines its owner. This is a documented strict
3NF/BCNF exception to allow efficient owner-based RLS and composite ownership FKs.
The redundant parent `(user_id,id)` unique constraints support those FKs. Do not
claim this ownership duplication is fully BCNF or remove its integrity constraints.

The five fixed payment methods and folder/transaction types use CHECK constraints
instead of extra lookup tables, as requested. Activity descriptions are intentional
small event summaries; `entity_id` has no polymorphic FK, so historical references
can survive a later administrator-approved purge of their subject.

## Reports without stored totals

Use existing Supabase client queries over active transactions. For database-side
aggregation, the inspection file includes an owner-filtered sum query. For example,
this monthly query is intended for an authenticated database context:

```sql
select date_trunc('month', transaction_date::timestamp)::date as month_start,
  coalesce(sum(amount) filter (where transaction_type = 'Income'), 0) as income_inr,
  coalesce(sum(amount) filter (where transaction_type = 'Expense'), 0) as expenses_inr,
  sum(case when transaction_type = 'Income' then amount else -amount end) as balance_inr
from public.transactions
where user_id = (select auth.uid()) and deleted_at is null
group by 1 order by 1;
```

Use calendar-year date boundaries. No report view/RPC is exposed in this initial
migration. If a reporting RPC is added later, preserve RLS and owner scoping; do
not run client-selected owner queries using privileged server credentials.
Business profit/loss remains the agreed simplified income-minus-expenses measure.

## Security checks and limitations

All five tables explicitly enable RLS. Ordinary verified users can SELECT their
own rows and INSERT/UPDATE only permitted business columns. Log writes, ownership
updates, timestamp spoofing and hard deletes are denied. INSERT uses WITH CHECK;
UPDATE checks both the previous and resulting row. All FK deletes are restricted.

Four private helpers perform eligibility checks, record validation, audit logging
and category seeding. Only eligibility and audit logging need SECURITY DEFINER;
all use a fixed empty search_path and qualified application/Auth object names.
Only the eligibility function is executable directly by authenticated users.
The private schema must not be added to the Data API's exposed schemas.

The verification scripts do not replace testing actual authenticated REST/API
requests, concurrent retries/archiving, and unverified/anonymous Auth identities
in staging. No SQL, including these verification scripts, has been executed as
part of preparing the files. No frontend, auth pages, advanced features, Storage
buckets, packages, deployment, Git commit or Git push are included.

References: [PostgreSQL numeric coercion](https://www.postgresql.org/docs/current/datatype-numeric.html),
[Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security),
[Supabase function security](https://supabase.com/docs/guides/database/functions).
