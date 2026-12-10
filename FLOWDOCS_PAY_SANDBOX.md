# FlowDocs Pay sandbox release

This release is a one-time USD payment pilot, not real payment processing. Existing FlowDocs subscription billing is unchanged.

- Independent merchants: Accounts v2, full Stripe Dashboard, Stripe collects processing fees and is responsible for negative balance liability as configured. Direct charges only, no additional FlowDocs application fee in the pilot. Enable Stripe Radar for Platforms and review Stripe Managed Risk prerequisites if applicable.
- Hosted onboarding, card capability status rechecked; no identity or bank details collected by FlowDocs.
- Itemized quotes and proposals are available without Stripe configuration. Payment terms must be reviewed separately from the agreement PDF. Editing the source PDF disables the payment request pending review.
- Payments are available only to the named payer after all signatures are complete. Checkout uses an account-scoped sandbox key and a signed webhook. The success page cannot mark a payment paid.
- Existing paid subscriptions use their own Stripe credentials and webhook.

## Sandbox activation prerequisites
1. In the **FlowDocs** Stripe Dashboard, complete Connect platform setup and create a separate sandbox. Use test-only onboarding and merchants; never use customer live payment data for testing.
2. Provision a restricted sandbox key with the permissions needed for Accounts v2, Account Links, connected-account Checkout Sessions and PaymentIntent retrieval. Set these secret values directly in Railway; do not paste them into chat or repository files.
3. Create a connected-account test webhook endpoint at https://myflowdoc.com/api/stripe/pay-webhook with event types: checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, checkout.session.expired, charge.refunded, charge.dispute.created. Store that endpoint's sandbox signing secret.
4. Set separate environment variables in Railway:
   - FLOWDOCS_PAY_MODE=test
   - FLOWDOCS_PAY_STRIPE_KEY=(restricted test key)
   - FLOWDOCS_PAY_WEBHOOK_SECRET=(sandbox endpoint secret)
   - FLOWDOCS_PAY_PILOT_USER_IDS=(approved workspace user IDs)
   - FLOWDOCS_PAY_ENABLED=true
5. Open FlowDocs Pay in an approved pilot workspace. Create the test merchant, finish sandbox onboarding, refresh to confirm capability readiness, and test a fictional proposal with authorized test recipients. Confirm successful/failed/delayed checkout events, retry behavior, refund/dispute reconciliation and no live charges. Test disabling sending and expired links.
6. Do not set live keys: the implementation rejects them. Before a live rollout, complete independent review of authorization, key scope, account and payout readiness, ledger reconciliation, dispute/refund operations, webhook and onboarding status, merchant terms, taxes and privacy, and obtain explicit approval. A separate implementation is needed for recurring payments, merchant receipt settings and scheduled payment reminders. No platform fee has been configured.

Stripe references: https://docs.stripe.com/connect/saas-platforms-and-marketplaces and https://docs.stripe.com/connect/accounts-v2 and https://docs.stripe.com/connect/direct-charges and https://docs.stripe.com/checkout/fulfillment
