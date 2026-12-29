# Cron Pulse

Monitor scheduled jobs from a Hairline workspace. The app reuses the starter’s email sign-in, Postgres session store, billing providers, visitor limits, bundled typeface and health endpoint. Check and ping records use the same Drizzle database. The simulator uses example data and a stateless demo endpoint.

Free supports five checks with a minimum interval of 300 seconds and one webhook per check. Pro costs $19/month and supports 100 checks, intervals from 60 seconds and multiple webhook destinations. Enter one URL per line. The evaluator purges ping records older than 90 days on both plans.

## Check a job

Create a check, copy its curl command and run it after a successful job. The first ping starts the clock. GET and POST both work. Append `/fail` to report immediate failure. A JSON POST accepts `durationMs`, `exitCode` and `note`. Plain text becomes the note. Bodies are limited to 32 KiB and notes to 500 Unicode code points. Keep credentials and sensitive output out of notes.

An interval ends at the next due time. A missed ping turns late during the grace period and down after it. Pausing keeps history but suppresses alerts. Resuming a previously active check starts a fresh interval. Delete removes the check and its history.

Treat ping URLs as write credentials. Share only the separate badge URL from History. The badge reveals the name and status. A webhook receives the name, status, timestamp and message, never the private ping URL.

## Schedule evaluations

Set `CRON_EVAL_SECRET` to a private random value. From a trusted scheduler, POST to `/api/checks/evaluate` every minute with the header `Authorization: Bearer <secret>`. Without a scheduler, overdue notifications depend on a workspace or check-list read. Explicit failures and recoveries trigger delivery on receipt. Configure Resend for hosted delivery. Webhooks must resolve to public IPv4 addresses. Use HTTPS to protect webhook secrets. Redirects are rejected.

The service records alert transitions before contacting providers to suppress duplicate sends. Delivery is best effort. Check server logs for failures. There is no automatic retry of failed deliveries.

## Try it locally

Follow the database instructions in README.md and use pnpm dev on http://localhost:3000. With no credentials the local preview opens a sign-in link in the requesting browser. Confirm it, upgrade, cancel the test plan and sign out. Reusing the link must fail. Never expose the development server or connect it to production data.

## Configure the hosted app

- Set APP_URL to the exact HTTPS origin, defaulting to https://cron-pulse.exe.xyz. Use a stable random VISITOR_SALT for request limits.
- Configure RESEND_API_KEY and EMAIL_FROM with a verified sender. Production fails closed without delivery. Keep email click tracking off. The sign-in page needs JavaScript to read the URL fragment and confirms by POST.
- Set STRIPE_SECRET_KEY, STRIPE_PRICE_ID for one recurring Pro price and STRIPE_WEBHOOK_SECRET. Enable the customer portal and subscribe the endpoint /api/billing/webhook to customer.subscription.created, updated and deleted events. Use a dedicated Stripe account or isolate the price and metadata. Validate with Stripe sandbox credentials before accepting payments.
- Only local development supports simulated billing. Production disables checkout without valid Stripe configuration. Never use simulated plans to authorize real paid resources. Stripe access follows active or trialing subscriptions for the configured price. Returning from checkout does not grant access. Check the current subscription and retry failed webhook deliveries before handling support requests.
- To enable analytics on the public page only, set NEXT_PUBLIC_ANALYTICS_DOMAIN and NEXT_PUBLIC_ANALYTICS_SRC to the domain and trusted HTTPS script URL at build time.

The starter reuses the UI kit, database health check, visitor identification and session store. It does not collect card details or store raw sign-in tokens.
