import { describe, expect, it } from "vitest";
import { hasVerifiedSubscriptionSession, subscriptionGateMessage } from "../shared/subscription";
import { subscriptionUpgradePath } from "../shared/subscription";
import { checkoutReturnUrls, isActiveSubscriptionStatus } from "./stripe";

describe("Flowdocs subscription gate", () => {
  it("requires a verified checkout session token before sending", () => {
    expect(hasVerifiedSubscriptionSession("")).toBe(false);
    expect(hasVerifiedSubscriptionSession("short")).toBe(false);
    expect(subscriptionGateMessage(null)).toBe("Choose a Flowdocs plan before sending your first document.");
  });

  it("accepts checkout session identifiers with the required minimum length", () => {
    expect(hasVerifiedSubscriptionSession("cs_test_123456789")).toBe(true);
    expect(subscriptionGateMessage("cs_test_123456789")).toBeNull();
  });

  it("routes an unsubscribed sender to the document-specific upgrade screen", () => {
    expect(subscriptionUpgradePath(42)).toBe("/upgrade?document=42");
  });

  it("recognizes paid active and trialing checkout returns while rejecting incomplete checkout sessions", () => {
    expect(isActiveSubscriptionStatus("paid", "active")).toBe(true);
    expect(isActiveSubscriptionStatus("paid", "trialing")).toBe(true);
    expect(isActiveSubscriptionStatus("unpaid", "active")).toBe(false);
    expect(isActiveSubscriptionStatus("paid", "incomplete")).toBe(false);
  });

  it("builds valid cancellation return URLs with and without a document identifier", () => {
    expect(checkoutReturnUrls("https://flowdocs.test").cancelUrl).toBe("https://flowdocs.test/upgrade?checkout=cancelled");
    expect(checkoutReturnUrls("https://flowdocs.test", 42).cancelUrl).toBe("https://flowdocs.test/upgrade?checkout=cancelled&document=42");
  });
});
