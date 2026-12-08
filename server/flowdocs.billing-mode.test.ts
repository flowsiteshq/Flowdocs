import { afterEach, describe, expect, it, vi } from "vitest";
import { createFlowdocsCheckout } from "./stripe";
import { isOwnerTestAccount } from "./ownerTest";
afterEach(() => vi.unstubAllEnvs());
describe("production billing controls", () => {
  it("does not create checkout when billing mode is not enabled", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_placeholder");
    vi.stubEnv("FLOWDOCS_BILLING_MODE", "");
    await expect(createFlowdocsCheckout({userId:1})).rejects.toThrow("not enabled");
  });
  it("does not enable live credentials in test mode", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_placeholder");
    vi.stubEnv("FLOWDOCS_BILLING_MODE", "test");
    await expect(createFlowdocsCheckout({userId:1})).rejects.toThrow("not enabled");
  });
  it("confines owner testing to the configured owner identity", () => {
    vi.stubEnv("FLOWDOCS_OWNER_TEST_MODE", "true"); vi.stubEnv("FLOWDOCS_OWNER_EMAIL", "owner@example.test");
    expect(isOwnerTestAccount({role:"admin",loginMethod:"owner",email:"owner@example.test"})).toBe(true);
    expect(isOwnerTestAccount({role:"admin",loginMethod:"google",email:"owner@example.test"})).toBe(false);
    expect(isOwnerTestAccount({role:"user",loginMethod:"owner",email:"owner@example.test"})).toBe(false);
  });
});
