# Deleting funded wallets and their linked plans

Run `supabase/migrations/20261222000000_delete_wallet_with_planning.sql` manually once in the Supabase project connected to the live website. It requires the existing planning migration (`20261215000000`); it works whether or not the later savings purchase/reminder update has been applied. Do not rerun old migrations. Applying this file replaces the owner deletion function and deletes no existing records on its own.

The user must type `delete` in the existing confirmation dialog. There is no zero-balance requirement. On confirmation, the owner-only function removes that wallet's notifications, payment occurrences, recurring schedules, savings allocation/purchase links, savings goals, transactions, legacy folders, wallet and associated activity records, in dependency order, in one database transaction. Pending payments and saved funds are intentionally included. A later failure rolls all earlier deletions back.

This permanently removes recorded money and history from this application. It does not move actual money, close an external bank account, transfer a balance into another wallet, or change another wallet's savings or records. The dialog explicitly states the expanded scope. The account itself remains active.

The existing live authorization, ownership checks, per-owner financial lock, RLS policies, transaction guards and foreign keys remain in place. Nothing disables triggers or adds a privileged bypass. The deletion function first removes the selected wallet's dependent records so its remaining guards can permit the ordinary financial-row deletion. Ordinary transactions and direct table deletes retain their existing protections.

After success, the app refreshes the wallet list, goals, payment reminders and notifications, and refreshes the private browser overview so deleted savings and unread notifications are not left behind.

Until this migration is applied, deleting a wallet with planning history can still be blocked by the old database function. The app describes this as a setup update rather than telling users to retain wallets permanently. No live database migration is executed automatically.

Verification includes a funded wallet with active and completed savings, a recorded savings purchase, pending payment dates, a paid expense, and notifications; a forced failure at the final bank deletion verifies complete rollback. Other-owner, anonymous, service-role and suspended calls are rejected. Other wallets, users and their financial records remain unchanged.
