# ISOMO email verification rollout

ISOMO uses the existing Supabase project, auth accounts, cohort records and approval table. Deploy the new authentication path after it passes the checks below on a staging project configured like production.

## Provider settings

- Enable email signup and **Confirm email**. Disable anonymous Supabase sign-ins. Public guest browsing is an application feature and does not create a Supabase identity.
- Set email OTP length to 6, expiry to 600 seconds and the resend interval to at least 60 seconds. The provider enforces expiry, consumption, replacement and Auth request and verification limits. Use the Auth settings and audit logs to verify the production limits.
- Apply [the code-only template](../supabase/templates/email-code.html) to both **Confirm sign up** and **Magic link or OTP**. These are separate templates for new and confirmed addresses. Confirm neither template includes a sign-in or confirmation link. Leave recovery, invite and email-change templates in place.
- Verify an authenticated production SMTP sender and set a delivery limit suited to that sender's quota. Built-in Supabase delivery is limited and is unsuitable for learner sign-in. Keep secrets in the provider settings.
- Confirm the current Google redirect configuration and test password recovery, invitations and email changes. They share the 600-second email verification expiry. Test the ten-minute boundary with freshly issued messages.
- Review the [Supabase OTP instructions](https://supabase.com/docs/guides/auth/auth-email-passwordless), [SMTP configuration](https://supabase.com/docs/guides/auth/auth-smtp) and [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits).

## Approval and sessions

Verified student accounts from `circles.rw`, `isomo.rw` and the administrator-confirmed `bridge2rwanda.org` domain qualify for automatic approval. The comparison uses the whole normalized domain. Teacher applications still require manual review. Existing decisions and roles come from the database. An account suspended in the administrator dashboard is denied by the Edge Function and the account status is checked in database policies.

Administrators see the outstanding application count, application details and an approval history. The history records status changes and their actor. The database atomically updates the decision and cohort on review, and enforces a per-administrator limit of 30 mutations per minute. Supabase Auth maintains the sign-in and token audit events.

The OTP build keeps the renewable session in Secure, HttpOnly, SameSite cookies issued by the same-origin session route. The browser keeps a short-lived Supabase access token in memory for existing API and Storage integrations. The session route renews through Supabase refresh token rotation and rejects cross-origin POST requests. Verify refresh, Google callback and sign-out in production-like browsers, including concurrent tabs.

## Performance and caching

Hashed frontend assets use immutable CDN caching. Public graphics and audio use bounded TTLs. Only successful public video search results are eligible for response caching. The application shell revalidates, and authenticated API and session responses use private, no-store policies.

The workspace bootstrap combines status and six authenticated startup requests into one request. The server still uses the learner's scoped Supabase client for assignments and private learning records. AI endpoints also delegate identity and approval to a single access request. The migration adds a role/status/email index for access lookups and an account/history index.

Vercel manages request distribution and function scaling. The application uses Supabase HTTP APIs instead of opening database sockets in Vercel functions. Keep this pattern unless measurements identify a workload that specifically needs direct SQL or a pooler.

## Release verification

1. Validate the migration, Edge Function and both security and performance advisors in staging. Confirm an authenticated learner can retrieve only their own records. Attempt the same read as pending and suspended accounts and from a different learner.
2. Confirm registration and re-entry for all three allowed domains, plus an unrelated inbox. Check verified approval, pending access, administrator approval and rejection, teacher review, suspension and reinstatement.
3. Verify real inbox delivery, invalid and expired codes, original codes after resend, replay, provider throttling, cookie attributes, multi-tab renewal, and Google sign-in. Use approved test accounts and never record codes or session credentials.
4. Compare first load, approved workspace load and repeat asset requests before and after using the same region and browser. Check private routes bypass the shared cache. Record timing and caching headers.
5. Apply the database migration, deploy the Edge Function, then release the verified frontend. Enable `ISOMO_EMAIL_AUTO_APPROVAL=true` in the Edge Function environment and `VITE_ISOMO_EMAIL_OTP=true` at frontend build time when the provider configuration is ready. When rolling back, restore the relevant confirmation and magic-link templates before returning users to password-based signup.
