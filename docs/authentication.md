# Ente Bank authentication

For the current email-or-phone password flow, its one-lookup phone resolution,
existing-account setup and manual migration, see [Phone sign-in](phone-login.md).
Phone is an alternate login name, not an SMS/recovery or verified-contact flow.

For USER/ADMIN authorization, migration order and secure first-admin setup,
see [Roles and the first administrator](roles-and-first-admin.md).
For the finalized dashboard/status migration and current rollout instructions,
see [Admin dashboard](admin-dashboard.md).

## Implementation

Existing forms call Next.js Server Actions; all credentials are validated again on the server. Registration allowlists full_name and the normalized phone as Auth metadata. The phone alias is captured only during account creation into its private indexed mapping; later editable metadata cannot change it. Supabase alone handles password storage and verification. Registration failures do not disclose another account's email or phone mapping.

The confirmation handler verifies a token hash, then inserts the profile through the signed-in user's existing RLS-protected client. It does not use privileged credentials for profile creation. Existing profile triggers seed default categories and append audit logs atomically. No migration is recreated, modified or applied.

The checked-in Phase 1 schema is compatible: profiles requires user_id, full_name and a unique normalized username; verified owners may insert these columns. There are no role/admin columns. Metadata is editable and is used only as validated profile input, never for authorization. Database verification against your cloud instance has not been performed.

Usernames are claimed at profile creation after verification, not at initial signup. If two users request the same name, the database unique constraint chooses the winner. The other verified user receives a profile completion screen and can choose another name. Profile creation retries tolerate an already-created profile without updating or reseeding it. After successful verification/setup the local session is signed out and the user is sent to login. If setup was interrupted, email/password login retries it. Username login is available after profile creation.

Username login performs an exact server-only profiles lookup with a Supabase secret key, then Auth admin getUserById to retrieve the email internally. That email is passed directly to password authentication and never returned to the browser. The privileged client is not used for financial reads, writes or dashboard access. Unknown usernames still perform a password request; failures use a generic message. This reduces enumeration signals but does not promise identical network timing.

The existing SSR clients and proxy handle session cookies and refresh. Dashboard authorization independently calls auth.getClaims() to verify the JWT signature, then reads current permissions through current_account_access. That database function checks the live Auth row, email verification, anonymity, role and suspension; JWT role/status metadata is never used for authorization. Transaction actions also verify signed claims and check the wallet under RLS, whose live is_verified_user predicate blocks unverified, deleted and suspended owners. Profile recovery and password changes still retrieve or reauthenticate the current Auth identity when needed. No session, profile or dashboard output is placed in shared application caches. Logout clears the local Supabase session and redirects to login; other devices remain signed in.

The public login page is statically prerendered; query-string notices are read inside a client Suspense boundary so visiting login can use the CDN. After rate limiting and password verification, login enters the protected dashboard. That entry checks live account permissions, routes administrators, and reads the profile once; login does not repeat those same database reads beforehand. Only missing profiles trigger an Auth user lookup and recovery, with incomplete profiles routed to setup. Distributed rate limits pipeline their two atomic counters into one HTTP request. Wallet transaction/summary tabs reuse the already-loaded snapshot through Next.js's native history integration; switching tabs does not reread financial history. Transaction pagination and explicit refresh still fetch current server data, and mutations revalidate the dashboard. Summary code loads when needed. These changes require a new production deployment to affect the live site.

Wallet creation verifies signed claims and relies on the insert's live RLS predicate for email verification, account status and ownership, avoiding a separate Auth user request. Financial history requests an exact count with the first batch only. If that response contains every matching row, no empty follow-up request is needed. Histories exceeding the actual API row cap, or responses without count metadata, still exhaust the stable cursor before showing totals. Validation, retry recovery and stale-write protection remain in place.

Dashboard styling and components are retained. Actual name, username and email replace the demo identity. Financial values are zero, records/folders are empty, and the demo toggle is removed. Financial modules remain unimplemented: their buttons show an availability notice. These zero values are an onboarding placeholder, not an aggregation of any pre-existing ledger. Password reset remains outside this change.

## Environment and infrastructure

Copy .env.example to .env.local and fill the values (keep real keys out of git):

- NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: existing public project configuration.
- NEXT_PUBLIC_SITE_URL: canonical origin, http://localhost:3000 in development and your HTTPS origin in production. Used for the verification destination.
- SUPABASE_SECRET_KEY: Supabase server secret key (legacy service_role JWT is also accepted by the SDK). Never use a NEXT_PUBLIC_ prefix or expose it in client code.
- UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN: shared Redis REST storage for all application instances. Required for production authentication; requests fail closed if missing or unreachable. Development without Redis uses an expiring in-process map, unsuitable for distributed hosting.
- AUTH_TRUSTED_IP_HEADER: optional name of a client IP header your ingress strips and overwrites. Only configure it after verifying your hosting provider's header trust guarantees; never trust a client-supplied forwarded header. When omitted, all clients share a conservative global IP bucket, while identifier limits still apply.

Limits use atomic Redis increment plus expiration, hashed identifiers/IPs and 15-minute windows. Login: 40 per IP bucket and 8 per identifier. Signup: 10 per IP bucket and 3 per email. Profile completion: 40 per IP bucket and 8 per authenticated user ID. Counts include successful attempts. Supabase Auth's own limits also apply. Username/email aliases have separate identifier buckets, bounded by the shared IP bucket.

## Supabase dashboard configuration

1. Use the existing project/schema. If Phase 1 is already applied, do not rerun it. Run supabase/verification/phase_1_inspection.sql read-only to confirm five RLS-enabled application tables, thirteen policies and the documented grants. Use the rollback-only security checks in a test project as documented in supabase/README.md.
2. Authentication > Providers / Email: enable email/password signup and **Confirm email**. Disable anonymous sign-ins for this application. Set minimum password length to at least 8 and configure uppercase/lowercase, digits and special character requirements to match the form. Enable leaked-password protection if your plan supports it.
3. Authentication > URL Configuration: set Site URL to the canonical application origin. Allow the exact confirmation URLs, such as http://localhost:3000/auth/confirm and https://YOUR_DOMAIN/auth/confirm. Avoid production wildcard redirect rules.
4. Authentication > Email Templates > Confirm signup: use this link instead of ConfirmationURL:

   ```html
   <a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email">Verify your email</a>
   ```

   The application supplies RedirectTo from NEXT_PUBLIC_SITE_URL. Keep the token hash out of analytics and request logs; configure hosting log redaction for this endpoint. The confirmation response sets no-store and no-referrer headers. Tokens are single-use; email scanners that follow links can consume them, so test with your delivery/security infrastructure.
5. Configure custom SMTP and a verified sender for production delivery. Review email OTP expiration and Auth rate limits. Keep private schema out of Data API exposed schemas and preserve all existing RLS/grants.
6. Obtain the server secret key from Project Settings > API Keys and store it only in server deployment secrets. Provision shared Redis separately. Restart/redeploy after setting environment variables.

References: [Supabase server-side email templates](https://supabase.com/docs/guides/auth/auth-email-templates), [server-only Auth admin lookup](https://supabase.com/docs/reference/javascript/auth-admin-getuserbyid).

## Manual acceptance tests

### Existing-project username login repair

If username login fails with database code `42501` (permission denied for
profiles), apply `supabase/migrations/20261209000000_username_login_lookup.sql`
once in the project's Supabase SQL Editor. It grants the server-only
`service_role` access to the two lookup columns; it does not change client
grants or RLS policies. Email login does not use this privileged lookup.

The local preview host `172.21.0.1` is allowed in `next.config.ts` because the
development server blocked its JavaScript resource requests. Restart the dev
server after configuration changes and reload the login page.

1. Register with a new email, valid name/username and strong password. Confirm loading/validation states and the inbox message. Before verification, confirm no profiles/categories rows were created and dashboard redirects to login.
2. Follow the email link, including from a different browser. Confirm redirect to login and exactly one profile plus seeded categories. Sign in with email/password; confirm dashboard displays your identity and zeros, no Arjun/demo records, and refresh maintains the session.
3. Log out using both the sidebar and account menu. Check redirect, refresh, direct /dashboard access, and browser back/forward cannot access authenticated server content. Sign in using username/password and repeat.
4. Register two different emails requesting the same username. Verify both. The second user should finish setup with another username without losing their Auth account. Confirm no cross-owner profile/category access and no duplicate seeding on retries. Email/password login recovers an interrupted verification/setup.
5. Try duplicate email registration, incorrect passwords, unknown username/email, unverified credentials, expired/replayed/malformed confirmation links and anonymous identities. Confirm generic login errors, no email leakage from username responses, and no unauthorized dashboard access.
6. Bypass browser validation with malformed/oversized action inputs. Confirm server rejection and no role/admin assignment even with extra metadata fields. Check existing constraints remain intact using the supplied security scripts in staging.
7. Exercise limits across multiple application instances, both username/email aliases, and Redis failure. Confirm authentication fails closed in production. Test the trusted IP header cannot be spoofed at your ingress.
8. Test production SMTP delivery, HTTPS redirects, mobile layout, profile menu and session refresh/expiry. No cloud/Auth/Redis end-to-end tests were executed during local implementation; these need your configured services and test inboxes.

## Local checks

Run npm run lint, npx tsc --noEmit, npm run build and node --test tests/auth.test.mjs. The isolated tests mock Supabase and cover validation, generic login failure, rate-limit rejection, server-only username resolution, unknown-user denial, profile recovery routing and registration metadata allowlisting. They do not substitute for the staging tests above.
