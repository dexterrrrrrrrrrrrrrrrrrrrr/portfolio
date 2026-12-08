# Contact email setup

The contact form POSTs to `/api/contact`. Name, email and message go only to
`anuragpaul2006@gmail.com`; replies go to the visitor. Newsletter subscription
is unchanged. No provider key is included in the browser bundle.

## Free plan and hard limit

Use **Resend Transactional Free**, not a trial of a paid plan. Keep the account
on Free, do not add paid products or enable pay-as-you-go. The provider enforces
100 emails per UTC day and 3,000 per month across all deployments/API keys in
the account. One accepted contact submission sends one email, with no visitor
confirmation email. These caps are provider-enforced, not an in-memory counter
that resets on Vercel cold starts. Requests over quota fail visibly; they are
not queued or retried. No code in this project upgrades the account.

Reference: https://resend.com/docs/knowledge-base/account-quotas-and-limits

This protection depends on keeping the provider account on Free. The code
cannot inspect billing with a sending-only key. Keep Vercel on Hobby too if
you require zero hosting cost; verify the existing project's plan before
deploying. A paid Vercel project may incur its own hosting charges.

## Activate in Vercel

1. Confirm the repository and current Vercel project/live URL.
2. Create a Resend Free account. Configure an existing domain you own as a
   verified sender; do not buy a domain for this change. If you have no domain,
   `onboarding@resend.dev` is restricted to testing to the Resend account email
   address; it is not a verified production sender.
3. Create a sending-only API key. In Vercel project settings, add
   `RESEND_API_KEY` and `CONTACT_FROM_EMAIL` as server environment variables.
   Do not paste keys into chat, commit them, or use `NEXT_PUBLIC_` names.
4. Confirm Free plan and caps, then set `CONTACT_EMAIL_ENABLED=true`.
   Configure Production and any intended Preview environment separately.
5. Redeploy. Submit a test from the live form; verify the name, email, message
   and Reply-To in Gmail (including spam). API acceptance is not proof of inbox
   delivery. Verify errors preserve the message and allow retry.

Set `CONTACT_EMAIL_ENABLED=false` and redeploy to disable delivery. For local
development, copy `.env.example` to `.env.local` and supply keys there.

The endpoint checks origin, limits body/field sizes, validates input, and uses
a honeypot. These reduce simple abuse but are not comprehensive bot protection;
the provider cap still bounds email sends if spam exhausts the allowance.

## Checks

Run `npm ci`, `npm run lint`, `npx tsc --noEmit`, `npm run build` and
`node --test tests/contact.test.cjs`. The handler tests use a mocked provider;
they do not send email or spend the allowance.
