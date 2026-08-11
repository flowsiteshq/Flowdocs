# Flowdocs Intake Processing QA

## Verified Processing Contract

Flowdocs now presents an inline processing response after each completed answer and before the following question becomes available. The processing response locks the current controls, announces its status through an accessible live region, shows a three-dot typing indicator, and updates the document-brief status. After **1,150 milliseconds**, the relevant next question is revealed.

| Customer response | Processing message | Next question or state | Verification |
|---|---|---|---|
| Document name | “Noting your working title and shaping the document brief” | Purpose | Active transition test and desktop/mobile processing preview |
| Purpose | “Adding that context to your document brief” | First recipient | Active transition test and desktop/mobile processing preview |
| First recipient | “Preparing a private signing route and your upload workspace” | Upload-ready state | Active transition test and desktop/mobile processing preview |

## Accessibility and Layout Review

The processing response uses `role="status"` with `aria-live="polite"`, while the conversation thread exposes its busy state. Inputs, buttons, and back navigation are disabled during processing so a user cannot accidentally submit a duplicate response. The typing dots respect reduced-motion preferences. Desktop and mobile preview routes were checked for all three transitions, confirming the status message remains directly after the relevant response rather than appearing at a fixed point in the conversation.

## Automated Evidence

The active Vitest suite includes `server/flowdocs.intake-processing.test.ts`, which verifies the configured delay and each transition sequence. The project suite completed with **five passing test files and fourteen passing tests**, followed by a successful TypeScript check.
