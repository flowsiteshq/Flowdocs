# FlowDocs launch readiness — December 8, 2026

## Owner pilot
- [x] Original GitHub repository and existing Railway service retained.
- [x] Fresh MySQL instance, persistent volume, and automatic daily/weekly/monthly backup schedules.
- [x] Private S3-compatible document bucket and app credentials configured as service references.
- [x] Database schema migration and live health probe verified.
- [x] Owner-only invitation signup and password sign-in, with owner-only test sending.
- [x] Private storage authorization, draft-only changes, recipient PDF review, multi-page field support, signed PDF export with appended signature record.
- [x] Manual signing-link delivery and optional transactional email integration.
- [x] Account-scoped subscription record and billing portal integration; explicit test/live billing mode required.
- [ ] First owner setup and real upload-to-sign-to-download acceptance test with non-sensitive sample documents.

## Public commercial release
- [ ] Verify myflowdoc.com custom-domain DNS and SSL.
- [ ] Securely configure and publish Google OAuth for customer signup; verify callback.
- [ ] Configure transactional email sender and provider key; verify delivery.
- [ ] Activate Stripe in test mode, verify checkout, webhooks, renewals, cancellation and account entitlements; then explicitly enable live billing.
- [ ] Confirm multipage placement across different PDF viewer/device sizes, Unicode text, image signatures and mobile accessibility.
- [ ] Review terms/privacy, operational monitoring, backup restores and actual signing evidence.
