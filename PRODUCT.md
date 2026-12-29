# cron-pulse

Sign in by email, see your current plan and change it from the workspace. Free and Pro are sample entitlements. Check Pro access on the server with the same activePlan query as the workspace before adding a paid feature.

## Try it locally

Follow the database instructions in README.md and use pnpm dev on http://localhost:3000. With no credentials the local preview opens a sign-in link in the requesting browser. Confirm it, upgrade, cancel the test plan and sign out. Reusing the link must fail. Never expose the development server or connect it to production data.

## Configure the hosted app

- Set APP_URL to the exact HTTPS origin, defaulting to https://cron-pulse.exe.xyz. Use a stable random VISITOR_SALT for request limits.
- Configure RESEND_API_KEY and EMAIL_FROM with a verified sender. Production fails closed without delivery. Keep email click tracking off. The sign-in page needs JavaScript to read the URL fragment and confirms by POST.
- Set STRIPE_SECRET_KEY, STRIPE_PRICE_ID for one recurring Pro price and STRIPE_WEBHOOK_SECRET. Enable the customer portal and subscribe the endpoint /api/billing/webhook to customer.subscription.created, updated and deleted events. Use a dedicated Stripe account or isolate the price and metadata. Validate with Stripe sandbox credentials before accepting payments.
- Missing Stripe credentials or BILLING_MODE=test selects a simulator. Never use simulated plans to authorize real paid resources. Stripe access follows active or trialing subscriptions for the configured price. Returning from checkout does not grant access. Check the current subscription and retry failed webhook deliveries before handling support requests.
- To enable analytics on the public page only, set NEXT_PUBLIC_ANALYTICS_DOMAIN and NEXT_PUBLIC_ANALYTICS_SRC to the domain and trusted HTTPS script URL at build time.

The starter reuses the UI kit, database health check, visitor identification and session store. It does not collect card details or store raw sign-in tokens.
