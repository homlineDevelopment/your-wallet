# Your Wallet on Vercel

The app uses the Next.js framework preset, `npm run build`, and the default
output directory. Keep `NEXT_BUILD_DIR` unset on Vercel; it is only an optional
local build-isolation setting.

`vercel.json` places application functions in `syd1`, alongside the current
Supabase project in AWS `ap-southeast-2` (Sydney). This avoids repeated
US-to-Australia network trips during sign-in and financial reads/writes. Keep
this setting aligned with the database if the Supabase project moves. The CDN
still serves public static pages near the visitor. Region changes apply on the
next deployment; confirm the new deployment's function region is Sydney.

Set these in Vercel Project Settings → Environment Variables for the deployment's
environment, then redeploy:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_SITE_URL` — the actual HTTPS production origin, without a path
- `SUPABASE_SECRET_KEY` — server-only, for username login and admin account actions
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` — production authentication
  deliberately fails closed without the shared rate limiter

When using Vercel's Upstash integration, its automatically supplied
`KV_REST_API_URL` and `KV_REST_API_TOKEN` pair is also supported. Connect the
resource to Production and redeploy. Do not use the read-only token: the limiter
must atomically increment and expire counters. Configure one complete pair.

Local `.env.local` values are not committed or automatically uploaded. Public
`NEXT_PUBLIC_` settings are included at build time, so changing them requires a
new deployment. Never prefix the Supabase secret or Redis token with `NEXT_PUBLIC_`.

The home page, login/register screens and browser icon no longer run the Auth
proxy. They can render without a Supabase connection. Protected routes and actions
still independently verify the account; missing configuration there must be fixed
in the deployed environment.

For a remaining Internal Server Error, open the failing deployment's Runtime Logs
and inspect the request for the affected URL. The generic error alone does not
identify the cause. Share the URL and error message, excluding keys and tokens.
Missing account-access RPCs require the documented SQL migrations; use
[wallet/account setup](wallet-account-management.md) for the latest migration and
recovery email configuration. In Supabase Authentication → Sign In / Providers,
turn **Confirm email** off so new accounts can sign in immediately. Supabase
then confirms new email identities automatically; the app's existing session,
role, suspension and ownership checks remain in place. Existing pending accounts
need confirmation through the Auth admin API once. Do not remove RLS checks.
Keep the production password recovery callback in the authentication URL settings;
recovery emails still prove possession before allowing a password reset.

References: [Vercel environment variables](https://vercel.com/docs/environment-variables),
[Next.js environment variables](https://nextjs.org/docs/app/guides/environment-variables).
