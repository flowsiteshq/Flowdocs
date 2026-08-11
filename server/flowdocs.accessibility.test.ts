import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { accessibleFieldLabel, signingErrorMessage } from "../shared/accessibility";

describe("Flowdocs accessibility contracts", () => {
  it("provides explicit field labels and useful required-field errors", () => {
    expect(accessibleFieldLabel("Date signed", true)).toBe("Date signed (required)");
    expect(accessibleFieldLabel("Company", false)).toBe("Company");
    expect(signingErrorMessage(false, false)).toBe("Please consent to use your electronic signature.");
    expect(signingErrorMessage(true, false)).toBe("Please complete every required field before signing.");
    expect(signingErrorMessage(true, true)).toBeNull();
  });

  it("ships visible keyboard focus and invalid-form styling", () => {
    const stylesheet = readFileSync(new URL("../client/src/index.css", import.meta.url), "utf8");
    expect(stylesheet).toContain("button:focus-visible");
    expect(stylesheet).toContain('input[aria-invalid="true"]');
  });
});
