# Flowdocs Subscription Checkpoint QA

## Scope

The subscription checkpoint was verified without opening a payment page or entering payment data. This review covers the local send gate, the checkout cancellation state, the unverified-return state, and the deterministic logic that accepts an active checkout return.

| Path | Desktop and mobile review | Result |
|---|---|---|
| Send gate | The send workflow reads the stored checkout-session identifier. When absent or invalid, it routes to `/upgrade?document=:id` before calling the send procedure. | Covered by unit test and route implementation |
| Checkout cancellation | `/upgrade?document=1&checkout=cancelled` keeps the draft available and clearly offers a return to secure checkout. | Visually verified |
| Unverified return | `/subscription/success?document=1` renders the recovery state when no verified Stripe session identifier is present. | Visually verified |
| Verified active return | Server logic treats a checkout session as active only when Stripe reports `payment_status=paid` and subscription status `active` or `trialing`. The successful view stores the verified session identifier and returns the user to their document. | Covered by unit test |

## Sandbox Checkout Follow-Up

The Stripe sandbox must be claimed before a real test checkout can be completed. Once claimed, open the Flowdocs upgrade screen, complete a test subscription using Stripe’s documented test card, and confirm that the success URL includes the checkout session identifier and returns to the document send screen. No real payment was initiated during this QA pass.

## Live Activation Prerequisites

The sandbox browser was opened directly to the protected `/send/1` route during QA. It correctly presented the Flowdocs authentication gate because that browser session is not signed into a workspace. The authenticated application preview was used for layout verification; a live send-to-upgrade click requires an authenticated browser session with a prepared document and recipient.

| Prerequisite | Required action | Why it matters |
|---|---|---|
| Flowdocs workspace session | Sign in to Flowdocs in the browser and create or open a prepared document. | The send action and its subscription gate are protected by workspace authentication. |
| Stripe test sandbox | Claim the configured Stripe sandbox before testing checkout. | A valid checkout session is required for the server to verify active subscription status. |
| Test activation | Complete the test checkout, then return through the supplied success URL. | The Flowdocs success page needs Stripe’s checkout session identifier to store the verified session and unlock sending. |

The route guard, upgrade path, cancellation state, unverified return state, and active-status logic are covered by the application implementation and automated tests. The successful external checkout return remains a user-run sandbox test; it was intentionally not initiated during this pass.
