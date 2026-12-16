# Email or phone + password

Registration now requires name, email, phone and the existing password fields.
Phone is an alternate login name for the same email account and password. No SMS
provider, OTP, extra password rules or separate account is introduced. Email
remains the recovery address. Existing email and legacy username logins remain
available; existing users can add/change their own phone under Dashboard → Account.

Numbers entered as a 10-digit Indian mobile normalize to +91. International
numbers need +country code. Spaces, parentheses, dots and hyphens are accepted;
normalized numbers must be unique. These numbers are not verified for phone
possession and must never be treated as verified contact details or used for
phone-based password recovery.

Email login makes zero phone lookups. Phone login adds one indexed, server-only
RPC joining the alias directly to the current Auth email, then uses the same
Supabase password authentication and protected dashboard checks. It does not use
the old username flow's second Auth admin lookup. Equivalent phone spellings
share a normalized rate-limit identifier. Passwords and login mappings are never
returned to the browser. The Sydney function placement and static login page are
unchanged.

## Manual activation

Review `supabase/migrations/20261216000000_phone_password_login.sql`, then run the
entire file once in the Supabase project matching Vercel's production project URL.
This migration does not depend on the planning migration. It creates one private
indexed alias table, explicit RLS and restricted RPCs, plus a signup trigger.
It does not change passwords, existing users, account roles, profiles or finances.
It has not been automatically applied to production.

Until applied, existing email login and email signup continue working. Signup
clearly says to use email and add the number under Account after phone setup is
complete, rather than promising a functioning phone alias. New accounts created
after activation get phone sign-in immediately. The server-side secret key already
used for legacy username login is also used for the private phone lookup; no new
environment variables or SMS settings are required.

The unique phone alias is inserted in the same transaction as Auth signup.
Duplicate numbers cannot produce two accounts through concurrent requests.
Changing editable Auth metadata later cannot change an alias. The signed-in
owner-only settings RPC derives the owner from auth.uid() and checks the live
verified/active account. Existing accounts are not automatically backfilled from
unverified/editable metadata. Account deletion cascades to its own alias.

## Checks

Run `node --test tests/*.test.mjs`, `npm run lint`, and `npm run build`.
Auth tests assert zero extra email lookups, one normalized phone lookup, generic
failure and unknown-number denial, required registration input and compatible rollout.
The isolated database test checks uniqueness/rollback, service-only resolution,
canonical email changes, metadata tampering, existing-user binding, suspension,
and cleanup. No migration is applied to the live database by tests.

After manual setup: register a test account, sign in with email and with both
local/+91 phone spelling, verify wrong passwords fail, attempt a duplicate phone,
and add/change a phone on an older account. Confirm old email sign-in still works
and measure repeat login on the production deployment. No OTP or SMS should be
sent. Genuine production phone-login timing requires this manual activation.
