import { describe, expect, it } from "vitest";
import { FLOWDOCS_PLANS, isPlanId, monthlyUsageWindow, planLimitError } from "../shared/plans";
import { checkoutReturnUrls } from "./stripe";
describe("FlowDocs package allowances", () => {
  it("defines three approved monthly prices and distinct allowances", () => {
    expect(Object.values(FLOWDOCS_PLANS).map(p=>[p.price,p.documents,p.recipients])).toEqual([[9,10,2],[22,50,5],[35,150,10]]);
    expect(isPlanId("unknown")).toBe(false);
  });
  it("allows the final document, blocks excess sends or recipients", () => {
    expect(planLimitError("starter",9,2)).toBeNull();
    expect(planLimitError("starter",10,2)).toContain("10 documents");
    expect(planLimitError("professional",1,6)).toContain("5 recipients");
    expect(planLimitError("business",149,10)).toBeNull();
    expect(planLimitError("business",150,10)).toContain("150 documents");
  });
  it("resets at the next UTC calendar month and retains plan on cancelled checkout", () => {
    const period=monthlyUsageWindow(new Date("2026-12-31T23:59:59Z"));
    expect(period.start.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(period.end.toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(checkoutReturnUrls("https://flowdocs.test",42,"starter").cancelUrl).toContain("plan=starter");
  });
});
