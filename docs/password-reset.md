# Self-service password reset

The login page links to `/forgot-password`. Users enter their registered email, request a reset link, open the email, choose matching passwords, and return to login. Recovery is by email even when the account normally signs in with a phone number.

The request action normalizes and validates email, applies the existing distributed authentication request limit, and calls Supabase Auth using a stateless publishable-key client. It performs no privileged identity lookup, sends no browser-supplied redirect and changes no session or password. Existing and unknown accounts receive the same neutral response. Provider or connection failures display a retry message rather than claiming email delivery.

The recovery token is consumed only when the new password is submitted. The existing recovery action verifies the emailed token, updates that identity's password, requests global sign-out and redirects to login. Missing/expired recovery links now offer a self-service request link. Duplicate form submissions are coalesced while pending. The public login and forgot-password pages remain statically rendered; no recovery requests are added to ordinary login or dashboard visits.

## Supabase configuration

This reuses the existing admin-triggered recovery email configuration; no SQL migration is needed:

- Set `NEXT_PUBLIC_SITE_URL` to the production HTTPS origin.
- In Supabase Authentication URL Configuration, allow the exact production `/auth/recovery` URL.
- In the Reset Password email template, retain:

  ```html
  <a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery">Reset your password</a>
  ```

- Email delivery requires working Supabase email/SMTP configuration. The app accepts the token-hash template above, not the default URL-fragment callback.

## Verification

Production build and targeted ESLint passed. All 140 existing tests and six self-service reset tests passed. The tests cover input rejection, rate limits, publishable-key usage, fixed HTTPS callbacks, neutral account responses, service errors and duplicate submissions. Existing recovery tests cover token verification before password updates and global sign-out.

No reset emails were sent to real users during this change. Live inbox delivery and current Supabase email-template/redirect settings have not been verified from this workspace. These remain deployment configuration requirements, not an asserted end-to-end email test.
