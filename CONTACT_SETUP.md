# Contact email setup

The existing contact form POSTs name, email and message to `/api/contact`.
The recipient is fixed to `anuragpaul2006@gmail.com`; Reply-To is the visitor.
The separate newsletter is unchanged. Provider keys stay server-side.

## Free allowance

The application reserves a slot before calling Brevo and caps the form globally
at 300 send attempts in any rolling 24 hours. All aliases, deployments and
server instances use one Redis key and an atomic Lua script with Redis's clock.
At capacity, new submissions return 429 with Retry-After and never reach Brevo.
Failed or uncertain sends keep their slot; retries are separate attempts.
Invalid input consumes no slots. No visitor data is stored in the counter.
Counter errors or missing credentials return 503 without sending (fail closed).
Existing emails sent before activation are not included in this new counter;
Brevo's account-wide daily delivery limit continues to apply independently.

Before deploying this cap, provision a persistent Upstash **Free** database
and connect Production through Vercel Marketplace, which supplies
`KV_REST_API_URL` and `KV_REST_API_TOKEN`. Direct Upstash connections can instead
set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in Production.
Do not use a temporary, unclaimed database or add a payment method. Do not
flush, delete, change the key or swap databases during a 24-hour quota window.
Keep the same database across all deployments. Preview remains disabled.
If the free database reaches its own allowance or is unavailable, sending stops.
Test quota behavior using mocks or an isolated database, never 301 real emails.

Keep Brevo on Free and Vercel on Hobby. Do not purchase credits, upgrade, or
add paid products. Brevo Free allows 300 email sends per day across the account;
unused daily sends do not roll over. That permits 9,000 sends in a 30-day month
or 9,300 in a 31-day month when used daily, rather than a pooled monthly quota.
Each accepted contact submission uses one email, with no visitor confirmation.

After the daily limit, Brevo may hold up to 1,000 transactional emails in a
retry queue; messages beyond the queue are not delivered. The application does
not automatically retry. Provider acceptance is not confirmation of inbox
delivery, and queued messages may arrive later. No code upgrades the account.
The financial protection depends on retaining the Free plan; the restricted
key cannot inspect billing. Vercel hosting limits apply separately.

Source: https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan

## Activate

1. Create a Brevo Free account and complete transactional email onboarding.
2. Verify the sender address in Brevo. Gmail senders may be rewritten by Brevo;
   authenticate a domain you control if available. Do not buy a domain for this.
3. Create a Restricted API key: Transactional email = All; every other resource
   = None. Brevo requires All to send within this resource; it also permits
   template/log management. Account and Wallet access are not needed.
4. Save `BREVO_API_KEY` as a Secret in Vercel Production. Save
   `CONTACT_FROM_EMAIL` as the verified email address without display brackets.
   Never commit credentials, paste them into chat, or use NEXT_PUBLIC_ names.
5. After confirming sender readiness and Free plan, set
   `CONTACT_EMAIL_ENABLED=true` and deploy the reviewed change.
6. Test the public form and verify Gmail receipt, content and Reply-To,
   including spam. API acceptance alone is insufficient to prove delivery.

Set `CONTACT_EMAIL_ENABLED=false` and redeploy to disable sending. Preview
remains disabled unless explicitly configured with its own credentials.
No fixed key expiry is supported, but Brevo still deactivates keys after
90 consecutive days without a successful API call. Watch its email reminders.

The handler checks origin/content type, bounds the streamed request body and
fields, rejects control characters, escapes HTML, and uses a honeypot. These
reduce simple abuse but are not comprehensive bot protection. Spam can consume
the daily free allowance, delaying legitimate messages.

## Verification

Run `node --test tests/contact.test.cjs`, `npm run lint`, `npx tsc --noEmit`,
and `npm run build`. Unit tests mock Brevo without sending emails. Complete a
real public-form/inbox test after production configuration.
