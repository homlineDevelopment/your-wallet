# Responsiveness changes

Next.js 16.5 dispatches a browser's Server Actions sequentially. The previous
notification/balance refresh was a Server Action, so a background read could
hold user saves and deletes behind it. The overview now uses an authenticated
GET `/dashboard/overview`, with private/no-store response headers and fresh
identity, live role/status and RLS-protected database access. It cannot enter
the browser's Server Action queue. No public/shared financial cache was added.

The mounted account's provider coalesces concurrent requests, reuses a recent
30-second snapshot across wallet navigation/focus events, and discards older
responses after a fresh page snapshot or explicit invalidation. Mutations and
manual refresh can force a fresh read. Failed responses can retry immediately.
This is UI reuse only: authorization and monetary mutations always run against
the current server/database state. Signing out unmounts this account's provider.

Ordinary transaction saves already refresh the wallet's RSC response. They now
reuse the reservation amount instead of additionally reconciling reminders and
recalculating every wallet balance. The displayed total/available values update
from the transaction response. Explicit wallet refresh still refreshes both
records and reservations. A newly created wallet missing from the existing
overview forces a fresh lookup.

For wallets with up to 100 transactions, the existing complete validated read
also supplies the already-sorted records for browser-side history pagination.
Next/Previous changes the URL through Next's native history integration without
prefetching/refetching the wallet. Reload, direct links and larger histories
still use the guarded server page. The 100-row cap bounds response growth;
financial totals always include the complete history, even with smaller API
row caps. Large-wallet reads request up to the standard 1000-row API capacity
per batch instead of 500; cursor exhaustion still supports smaller configured
caps. Mutation responses replace the snapshot with current records.

Planning mutations invalidate their affected module, notifications and (when
financially relevant) wallets rather than the whole dashboard layout subtree.
Notification read receipts fetch an indexed unread count instead of rerunning
all recurring schedules and wallet-balance calculations.

No SQL migration or new external service is required. Password verification,
current account permissions/suspension, ownership, exact INR arithmetic,
reservation limits, retry idempotency and stale-edit protections are retained.
The static public login page and Sydney function region remain configured.

Tests cover request coalescing, TTL reuse, out-of-order responses, mutation
invalidation, retry after failure, private endpoint authorization/cache headers,
small-wallet pagination and modified links, as well as the existing financial
and database suite. Real browser timing varies with cold starts and connection
speed; HTTP smoke measurements do not simulate browser dispatcher waiting.

## Additional response-time pass

Protected wallet, savings, payment, notifications and account pages now start their independently RLS-protected or guarded-RPC reads alongside current account authorization. The verified identity/client is deduplicated within the server render. No read result or read error is exposed before the live active USER check passes. Signed-out requests start no protected read, and admin/suspended redirects do not wait for a slower data read. This removes one sequential database round trip from those page critical paths without caching access decisions.

Wallet rename/deletion and planning mutations now verify the signed session and rely on the existing UPDATE RLS or transactional database function for live verification, suspension, role and ownership checks. They no longer make a separate current_account_access RPC before a write that checks that same database state again. Matching-expense searches retain their explicit account/role guard. Admin functions retain their administrative guards. No policy, grant, trigger, schema, amount guard or request limit changed.

Wallet, transaction and planning dialogs are split into on-demand chunks. The dashboard component-manifest chunk set decreased from about 77 KiB to 60 KiB uncompressed compared with the previous build. This is a build artifact comparison, not total browser transfer or a promised reduction in transaction time; framework code, compression and network caching are separate.

Public HTTP checks before deployment showed warm login requests around 130–340 ms from this workspace, while initial unsigned protected requests had higher cold-request overhead. These are not authenticated wallet benchmarks. Tests verify overlap, single identity verification, permission/error gating, fast admin routing, transactional RPC denials and live database RLS, including suspended-wallet rename. Full production build and lint remain required. No Supabase migration or new environment setting is needed for this pass.

Verification for this pass: 151 tests passed, targeted ESLint passed, and the production build passed. Live public-page measurements exclude a signed-in account; authenticated end-to-end speed improvements are inferred from the eliminated network dependencies and require checking with an actual user session after deployment.
