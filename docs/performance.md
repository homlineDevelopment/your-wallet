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
