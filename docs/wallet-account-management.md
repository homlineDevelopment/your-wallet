# Ente Wallet account and wallet management

Latest wallet deletion update: [Deleting funded wallets](delete-funded-wallets.md) allows an explicitly confirmed owner deletion to remove a funded wallet and all its linked savings/payment history. The additional `20261222000000` migration supersedes the earlier history-retention restriction described below.

The home page, authentication screens and user dashboard now use Ente Wallet and wallet terminology. Existing database table names and IDs are retained. The home CTA is ?Create your wallet?.

Administration now shows total registered, non-anonymous users and a searchable, paginated identity directory. Account details include name, username, email, verification, registration date, role, status and user ID. The identity directory excludes financial records. The separate [admin activity view](admin-dashboard.md) adds per-user wallet and transaction counts and combined balances through an administrator-only migration. The dashboard has delete-account and password-reset actions with confirmation; administrator accounts are protected.

## Required rollout

1. Apply `supabase/migrations/20261210000000_wallet_account_deletion.sql` manually as postgres, once, after all five prior migrations (including admin controls). The migration creates guarded RPCs and an Auth deletion cleanup trigger; applying it does not delete existing data. Do not rerun older migrations.
2. Keep `SUPABASE_SECRET_KEY` server-only. The existing server Auth client now also performs guarded Auth account deletion and sends recovery emails. It is never used to read users' financial records.
3. Set `NEXT_PUBLIC_SITE_URL` to the canonical site origin (HTTPS in production). Allow its exact `/auth/recovery` URL in Supabase Authentication ? URL Configuration.
4. In Authentication ? Email Templates ? Reset Password, use:
   ```html
   <a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery">Reset your password</a>
   ```
   This template is required: the recovery screen accepts token hashes, not the default URL-fragment flow. Keep the existing signup confirmation template. Configure SMTP as for signup. Redact token hashes from hosting/access logs.
5. Restart the app after environment changes. Test with disposable users and a real inbox in staging.

## Deletion behavior

Wallet cards include Delete wallet. The dialog names the wallet, explains permanent removal and defaults focus to Keep wallet. Confirmation calls a verified-owner RPC. A single transaction removes all wallet transactions (including soft-deleted ones), legacy folders, the wallet, and its associated activity records. Other wallets, shared owner categories and profile remain.

Account deletion authorizes the current administrator and resolves a USER target in the database. Supabase Auth's server-only `deleteUser(id, false)` removes the Auth account. A database trigger cleans linked application records in the same transaction. If cleanup fails, the account deletion rolls back. Existing administrative history is retained without Auth foreign keys. The trigger serializes with role changes and blocks deletion of ADMIN accounts, including a USER promoted after the target check. Deleted users fail existing live-account checks even with an old JWT.

Password reset sends an email to the canonical account email; it never returns a password or reset token to the administrator. The recipient chooses a strong password. The server verifies the single-use recovery token on submission, changes that identity's password and signs out all sessions. Invalid or expired links cannot change a password. The recovery URL uses no-store/no-referrer headers.

## Validation

Run `npm run lint`, `npx tsc --noEmit`, `node --test tests/*.test.mjs` and `npm run build`.

In staging, cancel and confirm each destructive dialog; check the selected wallet and its records disappear and another owner's records remain. Verify protected admins cannot be deleted, a suspended admin cannot call account operations, password email opens in a different browser, replayed/expired links fail, the old password stops working, and the recipient can sign in with the new password. Local tests cannot verify your hosted Auth service, email delivery or deployment secrets.
