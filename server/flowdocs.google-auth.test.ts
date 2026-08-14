import { describe, expect, it } from "vitest";
import { buildGoogleCallbackUrl, googleOpenId } from "../shared/googleAuth";
import { decodeOAuthState, encodeOAuthState } from "../shared/const";

describe("Flowdocs Google OAuth configuration", () => {
  it("builds the independent custom-domain callback URL", () => {
    expect(buildGoogleCallbackUrl("https://myflowdoc.com")).toBe(
      "https://myflowdoc.com/api/auth/google/callback"
    );
  });

  it("keeps the configured public Flowdocs origin free of trailing-slash drift", () => {
    expect(buildGoogleCallbackUrl("https://myflowdoc.com/")).toBe(
      "https://myflowdoc.com/api/auth/google/callback"
    );
  });

  it("namespaces Google subjects for stable application identities", () => {
    expect(googleOpenId("1234567890")).toBe("google:1234567890");
  });

  it("preserves a safe post-login Flowdocs return path in OAuth state", () => {
    const state = encodeOAuthState({
      redirectUri: "https://myflowdoc.com/api/auth/google/callback",
      nonce: "test-nonce",
      returnPath: "/start?resume=1",
    });

    expect(decodeOAuthState(state)).toMatchObject({
      redirectUri: "https://myflowdoc.com/api/auth/google/callback",
      nonce: "test-nonce",
      returnPath: "/start?resume=1",
    });
  });
});
