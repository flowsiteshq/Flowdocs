# FlowDocs launch readiness — December 8, 2026

## Existing product

FlowDocs is a document preparation and electronic signature application. The existing Professional subscription is $12 per month. The existing Railway service has a successful August 14 deployment; that deployment alone does not establish readiness for customers.

## Production launch gates

- [x] Identify existing GitHub and Railway service; preserve the original product.
- [x] Attach `myflowdoc.com` to Railway; DNS ownership, traffic-routing record and certificate are still pending.
- [x] Configure session signing secret and intended public origin in Railway (not yet deployed).
- [x] Develop safeguards for document storage authorization, draft-only document editing and original-PDF review in public signing flow.
- [ ] Restore or migrate the original MySQL/TiDB database without discarding existing records; run reviewed migrations and verify persistence/backup.
- [ ] Configure Google OAuth credentials and publish the consent application for customer access. Verify callback, login and logout.
- [ ] Replace or configure the legacy Manus storage integration with durable private object storage and verify uploads/downloads.
- [ ] Implement actual transactional signature-request emails and resend behavior. Verify delivery, failure handling, and signer completion notifications.
- [ ] Embed each actual signature and field value in the original PDF (including multipage layout and uploaded/drawn signatures); preserve an independent completion/audit record.
- [ ] Persist subscription entitlement per account across browser sessions and support subscription cancellation and renewal. Configure Stripe test credentials and test checkout, webhook and entitlement flows before enabling live billing.
- [ ] Test owner and signer workflows end-to-end with real infrastructure using non-sensitive sample documents; verify privacy, authorization, mobile and accessibility.
- [ ] Review terms/privacy and deployment monitoring/backup and only then enable public paid signup.

Do not represent the current Railway deployment as commercially ready or charge customers before the gates are complete. No data migration or live Stripe charge has been performed.
