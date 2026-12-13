# FlowDocs persistent Kai concierge release

Date: December 13, 2026 (America/New_York)

## Problem and confirmed cause

The reported interaction split one task between Kai and Document Studio. Earlier dialogue was held in the original browser tab, while Studio opened its own creation state. Only a workflow-specific link recovered a completed Kai draft; navigating to plain Studio could show an empty composer. The old voice component also unmounted when the page changed.

The production failure shown in the screenshot was confirmed in Railway logs at 21:42:53 UTC: `[Kai draft] Request incomplete response_validation ZodError`. The corresponding `kai.chat` request returned HTTP 500 after 4,773 ms. Existing logging did not retain the rejected field or raw model response, so no more specific malformed-field claim can be made. Earlier successful requests do not establish that this handoff worked.

## Implemented behavior

- A persistent Kai panel lives above authenticated page transitions. Kai, Studio, document details, field preparation and final review share one active conversation.
- Conversations, unfinished text, document body/title, intended recipients, workflow ID and document ID persist on the server. Records are scoped to the workspace and actual authenticated person.
- Kai uses the entire bounded conversation and current canonical draft, requests strict structured responses, asks for missing material facts, and proceeds without requiring a separate Generate action.
- A complete draft automatically becomes an editable, branded Studio PDF. Kai opens that exact document and remains available for further conversation.
- Revisions continue the same workflow and use its existing credit. Questions and incomplete clarifications do not create a paid document. A separately requested new document receives its own saved workflow and credit.
- Signature preparation collects exact names and emails, prepares signature/date fields on the existing draft, and opens the review screen. It never sends or signs a document.
- The final review reads fresh saved recipient details before opening. An explicit new Kai preparation version refreshes that form and resets review confirmation; ordinary manual changes are not overwritten by background refreshes.
- One voice component remains mounted across in-app navigation, including opening Studio and preparing signatures. Explicit new-document requests can continue within the same active voice session.

## Persistence, recovery and concurrency

Migration `0029_kai_concierge.sql` adds `kaiConciergeSessions` and `kaiConciergeTurns`. The pre-start verifier checks both tables. Existing documents and the credit ledger are retained.

Each turn has a stable ID and request hash. Optimistic session versions, per-session leases and the existing credit ledger prevent stale-tab overwrites, duplicate completed drafts and duplicate credits on retry. A model result saved before a later persistence interruption can be recovered without asking the model again. A failed PDF export retains the canonical text and document binding, so retrying does not create another document.

Input autosaves in the background without disabling the first Send click. Pending requests survive reload with the same turn ID. A late response from another workspace is ignored. Unsaved manual Studio edits remain visible until the user explicitly loads Kai's newer saved version.

Legacy Kai and Studio state is imported separately under its original workspace scope and workflow ID. Missing historical notes precede current confirmed corrections. Completed plain-text ledger output can be recovered; Express JSON envelopes are not treated as ordinary document bodies. Unmatched old jobs lacked actor attribution, so only their owner can recover them. Information that existed only in a lost original browser session cannot be reconstructed by this migration.

Studio preparation rechecks draft status and the expected PDF file key inside its database transaction. It cannot overwrite a concurrently sent document or use coordinates generated from an older source. Recipient replacement and new signature/date fields commit together.

## Verification

| Check | Result |
|---|---|
| Full automated suite | 479 tests passed across 87 files |
| TypeScript | Passed with no diagnostics |
| Frozen production client/server/migration build and packaged fonts | Passed |
| Persistent concierge rendered harness | 17 scenarios passed |
| Existing Express browser scenarios | 13 passed |
| Existing waiver/kiosk browser scenarios | 11 passed |
| Existing Team browser scenarios | 13 passed |
| Rendered exceptions / unexpected API calls | None across the fixture suites |
| Credit lifecycle in rendered concierge | Two distinct documents; two credits total; same-document revisions and preparation covered |
| Whitespace validation | `git diff --check` passed |

The concierge harness covers original Kai and Studio note recovery; navigation to a populated editor; actual textarea revision; protecting unsaved manual edits; first-click Send during delayed autosave; reload recovery; same-turn retry; actual populated recipient inputs despite a cached empty Send form; same-route re-preparation and manual-email preservation; persistent synthetic voice across routes; spoken retry; a separate new document; desktop/mobile fit; and late response/workspace isolation.

The server tests use the real Kai router/credit ledger logic with synthetic database/provider adapters. They cover free clarification, one completed draft, free revision, replay, post-generation recovery, PDF failure recovery, stale session versions, actor isolation, legacy context ordering and concurrent draft/send protection. The old recipient-cache bug was reproduced before the fix, then the strengthened rendered test passed.

Browser fixture timings are not production model latency. Synthetic microphone events establish route continuity, not acoustic quality or mobile operating-system behavior. Production release and live checks are recorded separately after deployment.

## Practical boundaries

Voice requires an explicit microphone start. It pauses when the browser/app is hidden, when the workspace changes, on logout or explicit stop, and at session limits. Available finalized/partial transcript text is retained before pausing. Background or locked-phone recording is not promised.

No material party details, recipient addresses, legal terms or signatures are fabricated. Human review of the actual document, prepared fields and exact recipients precedes sending. The existing provider time budget and revision/context limits remain in force; a bounded failure is not counted as a completed document or a universal sub-30-second success.

Production verification uses a clearly labeled fictional private draft. No real agreement is sent or signed, and no payment, invitation or access change is part of this verification.

Provider reference: https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=chat


## Initial live deployment and verification

Commit `6a3143041ed225046ec393781361310a94fe031e` deployed successfully on Railway as `987fa7ac-cf80-4faa-b741-1bbfa3c9053d` at 5:10:52 p.m. America/New_York. Its Git tree `4a12c6d6772f6d4b47d194fc61e4491782dd03b9` exactly matched the tested local tree. Migration and private-storage verification passed before startup.

The authenticated production UI recovered an earlier completed plain-text Kai draft from the existing ledger without using another credit. A separate fictional task then exercised:

1. `mydojo nda` returned a focused question without a credit charge.
2. Supplied fictional terms produced private draft 20, automatically opened in populated Studio. The explicit word “today” became December 13, 2026.
3. A three-to-four-year revision updated the actual Studio textarea and retained the same document.
4. Two explicitly supplied fictional signers appeared on final review with their exact emails and four prepared signature/date fields. The review checkbox remained unchecked and Send disabled.
5. Reloading the saved review retained the document and recipient information. Kai's saved history and canonical document remained available.
6. The account's AI balance moved from 14 to 13 and remained 13 through the revision and preparation.

Observed production HTTP durations (including server work) were 2,992 ms for clarification, 5,330 ms for complete drafting and PDF saving, 3,861 ms for revision, and 4,917 ms for recipient interpretation plus 429 ms for PDF/field preparation. All returned HTTP 200. These are individual live observations, not a universal latency guarantee or physical speech measurement. No warning/error runtime events were returned for the checked live-test interval.

The live check also exposed a semantic issue beyond the synthetic data: a multi-signer instruction could be classified as a discussion, and the model could describe changed printed names in its answer without changing the canonical body. The follow-up routes substantive signer updates through a free same-document revision and explicitly requires confirmed printed names to be reflected in the canonical body. Its targeted regression and final deployment are recorded next.


## Follow-up validation

The multi-signer update regression passed in the complete 17-scenario concierge harness. Its synthetic provider intentionally leaves the canonical body unchanged for discussion responses, so it fails with the former classification and requires the free revision path. It checks both printed names in canonical/saved text, both exact recipient inputs, the same document/workflow, unchanged credit and resumed listening. Combined with the 37 existing browser scenarios, 54 rendered scenarios passed. The 53 relevant allowance/concierge server tests, TypeScript, frozen production build and whitespace checks also passed after this change.

The live final-review voice controls reported `Natural voice · ElevenLabs active`. No physical microphone recording was started; the route-continuity microphone tests remain synthetic.


## Final production result

The signer-text correction deployed as commit `03adefd3e6fd9a7f3d6c32a103f77420c26ab575`, Railway deployment `4eed6111-0334-4b14-bc1e-f9b158fe9acc`, with terminal **SUCCESS** at 5:18:56 p.m. America/New_York on December 13, 2026. Git tree `0350640d66c8b510436cd92be25e38b23697cb9c` matched the tested local tree. Database migrations and private file storage passed their startup checks.

After loading the deployed application again, the same private test conversation and document 20 were recovered. Repeating the two-signer instruction updated the canonical document's printed names to Alex Example and Jamie Example while preserving both company names, the four-year confidentiality term, effective date and other wording. The application automatically returned to final review for that same document with both correct recipient rows and four regenerated signature/date fields. The review checkbox remained unchecked and Send disabled. Returning to Kai showed the corrected canonical body and **13 AI credits**, unchanged from the first completed test draft.

The final live revision/PDF-saving request returned HTTP 200 in **4,623 ms**. Final field preparation returned HTTP 200 in **221 ms**. No warning/error runtime events were returned for the final verification interval. The PDF's branded layout and separate two-signer signature page were visually checked in the authenticated document preview. The prepared review remained available after returning through browser history.

Final test state: fictional private document `QA TEST — Kai Concierge Verification`, document 20, draft status. Two fictional example.invalid recipients, four prepared fields, no signature, no email send, no agreement accepted, no payment, and one AI credit used across the complete tested workflow.

This report and the compact browser evidence are retained on the `fix/kai-concierge-2026-12-13` branch. The production code is commit `03adefd3e6fd9a7f3d6c32a103f77420c26ab575`; the final report update does not require another application deployment.
