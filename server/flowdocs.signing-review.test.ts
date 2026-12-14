import { describe, expect, it } from "vitest";
import { reviewPage } from "../shared/signingReview";

describe("Private signing review", () => {
  it("keeps conditions, negations, amounts and timing in the original wording", () => {
    const clause = "Unless waived, you must not pay $25.50 within 5 days.";
    const result = reviewPage("Welcome. " + clause + " Thank you.");
    expect(result.map((item) => item.title)).toEqual([
      "Payment",
      "Deadlines and renewal",
      "Responsibilities",
    ]);
    for (const item of result) expect(item.quotes).toEqual([clause]);
  });
  it("groups overlapping topics and removes repeated text", () => {
    const result = reviewPage(
      "Cancel with notice. Cancel with notice. Keep this confidential.",
    );
    expect(result.map((item) => item.quotes)).toEqual([
      ["Cancel with notice."],
      ["Cancel with notice."],
      ["Keep this confidential."],
    ]);
  });
  it("leaves empty scans and unmatched pages empty", () => {
    expect(reviewPage("  ")).toEqual([]);
    expect(reviewPage("Cover sheet")).toEqual([]);
  });
});
