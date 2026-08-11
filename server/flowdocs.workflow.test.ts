import { describe, expect, it } from "vitest";
import { canCompleteSigning, signingQueue, statusLabel } from "../shared/flowdocs";

describe("Flowdocs workflow rules", () => {
  it("uses clear, user-facing labels for document statuses", () => {
    expect(statusLabel("draft")).toBe("Draft");
    expect(statusLabel("pending")).toBe("Waiting");
    expect(statusLabel("completed")).toBe("Completed");
    expect(statusLabel("declined")).toBe("Declined");
    expect(statusLabel("void")).toBe("Voided");
  });

  it("orders recipients by configured signing order only when ordered routing is selected", () => {
    const recipients = [
      { id: "harper", signingOrder: 2, status: "pending" as const },
      { id: "mira", signingOrder: 1, status: "pending" as const },
    ];

    expect(signingQueue(recipients, true).map(recipient => recipient.id)).toEqual(["mira", "harper"]);
    expect(signingQueue(recipients, false).map(recipient => recipient.id)).toEqual(["harper", "mira"]);
  });

  it("requires all mandatory fields and explicit signature consent before completion", () => {
    expect(canCompleteSigning(["Harper Cole", "08/11/2026"], true)).toBe(true);
    expect(canCompleteSigning(["Harper Cole", ""], true)).toBe(false);
    expect(canCompleteSigning(["Harper Cole"], false)).toBe(false);
  });
});
