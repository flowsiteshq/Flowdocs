# FlowDocs loose-end completion and release verification

Date: December 13, 2026

This follow-up addresses the open engineering findings in `flowdocs-2026-12-13.md`. It builds on the deployed Express release `8e2e7cd1704ca3c4c8d7dcfe3526e1c971a61352`. The earlier report remains a historical record of that release.

## Completed changes

### Team invitations and workspace access

The Team page now creates a real invitation, submits its email through the existing transactional provider, and reports whether the provider accepted it. A failed or unavailable email path provides a private invitation link. Links expire after seven days; only token hashes are stored. Resending rotates the token. Acceptance is single use and requires the exact matching verified Google identity. Legacy invitation rows receive no access automatically.

Owners can change member/admin roles or revoke access. The workspace selector allows accepted members to switch between their own and shared workspaces. Members manage documents, contacts, templates, waivers, and related drafting workflows. Admins additionally manage profile and branding. Only the owner controls invitations, team roles, subscription billing, and payment-account configuration. Platform administration continues to check the real authenticated account.

The server checks current membership on each scoped API request and private PDF/storage request. Revocation prevents subsequent requests. A per-tab expected-workspace header prevents an older tab from saving a draft into a workspace selected by another tab. Draft recovery is isolated by both actor and workspace. Invitation HTML is sent with no-referrer and private/no-store policies.

Migration `0028_team_invitations.sql` adds membership, expiry, delivery and hashed-token columns, plus lookup indexes. It is additive and does not delete customer data or activate old invitations. The migration verifier checks the new columns before startup.

Evidence: `server/flowdocs.team.test.ts` contains 30 lifecycle, authorization and HTTP PDF-access tests. They cover token rotation/replay/expiry, wrong email, unverified identity, acceptance/revocation races, owner-only settings, stale tabs and per-request membership checks. `qa/team-browser.mjs` covers the rendered workflow with synthetic APIs.

Shared-workspace document events now identify the authenticated person by name, email and stable account ID. Request-local AsyncLocalStorage keeps concurrent teammate actions isolated, checks the workspace owner scope, and restores nested contexts. Explicit signer and automated FlowDocs actor labels remain intact. Five new regressions cover interleaved real create routes, the void route, nested and cross-workspace scopes, failure cleanup, and calls without an authenticated request.

### Generated PDF language coverage

Generated PDFs now embed local Noto fallback fonts when text needs them. The identified Chinese and Arabic failures are fixed. Arabic and Hebrew use OpenType joining, positioned combining marks, bidi run order, mirrored punctuation and paragraph alignment. Unspaced Chinese wraps within the page width. Non-Latin signer names are preserved in signed PDF values and records instead of being transliterated or replaced with question marks.

Ordinary supported Latin documents retain their existing standard fonts and page geometry. Extended Latin, Greek and Cyrillic use fallback coverage. Brand Center accepts Unicode company names and initials. Arabic/Hebrew seal lettering remains straight and connected in both preview and export.

The seven gzip-compressed font assets total 7,065,122 bytes and are copied to `dist/fonts/` during the production build. Source hashes and license notices are included. Only used glyphs are embedded in exported PDFs; no runtime font-CDN request receives document text.

Evidence: seven new multilingual regressions generate PDFs, inspect embedded font glyph outlines, verify preserved names, check Arabic joins/marks/mixed punctuation, enforce wrapping, and exercise unsupported-character recovery. Six related PDF suites passed 36 tests. A production-style compiled renderer created a mixed Chinese/Arabic two-page PDF with four signing fields in a single local observation of 791 ms and 20,907 bytes. This is renderer-only timing, not total document-creation latency.

Boundary: these fonts do not cover every Unicode character. Rare ideographs, Korean syllables, emoji and unsupported scripts can still produce an explicit character-level error. The draft is retained. Noto Sans SC uses Chinese glyph forms, including for its shared Japanese characters. PDF readers vary in bidirectional copy/paste handling; logical ActualText spans are included.

### Bounded older Kai, Studio and waiver drafting

Ordinary Kai and Studio drafting now use a shared 25-second provider-work budget, with any individual provider request limited to 22 seconds including response-body reading. Automatic official-source research has an eight-second cap inside the same budget. Explicit research requests are capped at 22 seconds. A pending cached search respects the joining request's remaining budget.

The old hidden second generation request has been removed. Complete formatting that can be recovered within the original response is still accepted. Truncated, refused and incomplete results are rejected before they can be stored as complete or charged. Timeout and validation failure release the request lock and preserve input. An explicit retry still uses the existing account/workflow ledger to avoid duplicate credits. Cooldown is two seconds and stale lock duration is 45 seconds.

State-specific drafting retains its official-source requirement. If that check cannot finish, Kai returns a clear no-charge clarification instead of claiming legal verification. The visible Waiver Suite Create with Kai action continues to open the waiver composer and apply the result back to the waiver editor. It does not redirect to ordinary document signing.

Evidence: `flowdocs.kai-deadline.test.ts`, the expanded allowance-router tests, existing jurisdiction/voice/resume tests, and the rendered waiver harness. Covered cases include stalled fetch, stalled body, one budget across research and generation, no hidden retry, no charge on failure, explicit retry, and cached recovery.

### Signature email delivery

Signature requests now use the provider's batch endpoint, with up to 100 private messages per request. Each message contains only its recipient's address and signing link. Sequential signing continues to notify only the next eligible signer. Large batches are paced; one 12-second deadline covers the entire dispatch and response bodies.

Initial dispatch has a stable content-based idempotency key. Explicit reminders use separate keys, with repeated clicks within one minute coalesced. Responses count unique accepted message IDs. Rejection, malformed data, and timeouts are reported as unconfirmed rather than delivered. Send, resend, and scheduled-reminder wording distinguishes provider acceptance from inbox delivery. The source document and manual signing links remain available on email failure.

Evidence: nine focused signature-email tests cover batching/privacy, sequential order, duplicate requests, reminder separation, >100 recipients, partial/malformed responses, duplicate IDs, stalled fetch/body, and manual configuration fallback.

Provider references:

- https://resend.com/docs/api-reference/emails/send-batch-emails
- https://resend.com/docs/dashboard/emails/idempotency-keys

## Combined verification

| Check | Result |
|---|---|
| Full automated suite | 83 test files; 441 tests passed |
| TypeScript | Passed |
| Production client/server build and packaged fonts | Passed |
| Express rendered browser harness | 13 scenarios passed |
| Waiver/kiosk rendered browser harness | 11 scenarios passed |
| Team rendered browser harness | 13 scenarios passed |
| Browser exceptions and unexpected API calls | None in the three fixture harnesses |
| Desktop/mobile review | Express, waiver and Team views checked; mobile role-selector clipping fixed |
| Whitespace validation | `git diff --check` passed |

The initial integrated run exposed two stale expectations: logout previously cleared one cookie but now correctly clears the authentication and workspace cookies, and a preview source assertion referenced the old procedure name. Both expectations were updated to require the intended behavior. The subsequent complete suite passed all 436 tests. After the five actor-attribution regressions were added, the final complete suite passed all 441 tests across 83 files.

The 37 browser scenarios run only on localhost with synthetic API responses. Their timings do not establish live model performance. A synthetic waiver submission tests completion and kiosk clearing; it applies no real signature. The harnesses do not create real users, send invitations or signature requests, publish waivers, charge cards, or alter production memberships.

## Read-only external integration checks

- The connected email provider shows prior FlowDocs welcome, signature-request and completed-document emails marked delivered. These existing records confirm earlier live delivery; they are not a fresh end-to-end test of the new batch implementation.
- The live FlowDocs Stripe account has an enabled webhook at `https://myflowdoc.com/api/stripe/webhook`, with all subscription lifecycle and payment-risk events used by the application enabled.
- Its three active recurring prices are USD 9, 22 and 35 per month, matching the Starter, Professional and Business catalog. No price, checkout, subscription, webhook or account settings were changed during these checks.
- Signed synthetic webhook tests cover signature verification, environment mismatch, lifecycle recording, paid-versus-unpaid checkout handling and retryable persistence errors. No live payment was performed.

## Production verification

The main completion release `9ab9161dd38f2e4cbce3e67772d6412bda1e5f0c` reached Railway **SUCCESS** on December 13, 2026 at 3:26 p.m. America/Chicago. Deployment `d887e6f5-817f-4d24-bd7b-e974fb116821` logged verified database migrations, verified private storage, and a successful `/api/health` check. Its Git tree matched the tested local tree, including every font asset.

The refreshed authenticated production UI showed the workspace selector and owner role, the Team page and invitation form, and Waiver Suite's Create with Kai action opening the composer in waiver mode. No invitation or waiver was submitted.

A private draft named `QA TEST — Multilingual PDF Verification` was saved through production Express using English, Chinese and Arabic text. Its 43,762-byte, one-page PDF downloaded successfully. Extracted font metadata confirmed embedded Noto Chinese and Arabic subsets. The rendered production PDF was visually inspected: Chinese glyphs and connected, right-aligned Arabic were visible and within page bounds. The draft uses fictional test text, has no recipients and was not sent or signed; no AI credit was used.

The final actor-attribution release is **`6efbc84ece5adb98e51fc547635909aadac453a0`**, Git tree `b0f66960a3e6c94eef70c57b0b7e4041ed8e6249`, matching the fully tested local tree. Railway deployment **`76c4afc9-fa86-44d5-a88f-0f351ee0bbf0`** reached **SUCCESS** on December 13 at approximately 3:31 p.m. America/Chicago. Its predeploy step again verified database migrations and private storage; the server started normally.

After refreshing production to that release, the same private QA draft was edited and saved successfully. The document's Activity section recorded its PDF generation under the authenticated person's name, email and stable account ID. The document remained a draft with no recipients. Historical events still have their original labels; they were not rewritten to invent attribution. The final in-app PDF viewer rendered the updated English, Chinese and Arabic text on one page with normal pagination and zoom controls. The live QA document is available to the authorized owner at `https://myflowdoc.com/documents/19`.

All identified engineering gaps in this follow-up are closed. The provider and performance limitations described in this report remain measurement boundaries, not claims of universal coverage or live transactions that were not performed.

## Performance interpretation

The previous release's real browser draft measured 4.8 seconds, and four direct-provider checks measured 3.181–6.080 seconds. This follow-up removes known unbounded provider waits and serial per-recipient email latency. It does not turn a small sample into a universal 30-second guarantee. Network, database, large uploads, user input/review and signatures remain distinct measurements. Timeout fallback is not reported as a completed AI document.
