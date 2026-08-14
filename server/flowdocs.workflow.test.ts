import { describe, expect, it } from "vitest";
import { canCompleteSigning, fieldAssignmentError, recipientRoutingError, sendReadiness, signingQueue, statusLabel } from "../shared/flowdocs";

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

  it("requires a source PDF, prepared fields, recipients, and complete assignments before sending", () => {
    expect(sendReadiness({ hasSourcePdf: false, fieldCount: 2, recipientCount: 1, assignmentCount: 2 })).toContain("source PDF");
    expect(sendReadiness({ hasSourcePdf: true, fieldCount: 0, recipientCount: 1, assignmentCount: 0 })).toContain("required field");
    expect(sendReadiness({ hasSourcePdf: true, fieldCount: 2, recipientCount: 1, assignmentCount: 1 })).toContain("Assign every");
    expect(sendReadiness({ hasSourcePdf: true, fieldCount: 2, recipientCount: 1, assignmentCount: 2 })).toBeNull();
  });

  it("keeps recipients distinct for any-order signing while retaining field assignment targets", () => {
    const recipients = [{ email: "one@example.com", signingOrder: 1 }, { email: "two@example.com", signingOrder: 2 }];
    expect(recipientRoutingError(recipients)).toBeNull();
    expect(recipientRoutingError([{ email: "one@example.com", signingOrder: 1 }, { email: "ONE@example.com", signingOrder: 2 }])).toContain("unique email");
    expect(fieldAssignmentError([11, 12], [{ fieldId: 11, signingOrder: 1 }, { fieldId: 12, signingOrder: 2 }], [1, 2])).toBeNull();
    expect(fieldAssignmentError([11, 12], [{ fieldId: 11, signingOrder: 1 }, { fieldId: 11, signingOrder: 2 }], [1, 2])).toContain("exactly once");
  });
});
