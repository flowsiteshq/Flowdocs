import { describe, expect, it } from "vitest";
import { canAutomaticallyRecover, isDeploymentChunkError } from "../client/src/lib/deploymentRecovery";

describe("deployment update recovery", () => {
  it("recognizes stale Vite dynamic import failures", () => {
    expect(isDeploymentChunkError(new TypeError("Failed to fetch dynamically imported module: https://myflowdoc.com/assets/PreparePdfCanvas-old.js"))).toBe(true);
    expect(isDeploymentChunkError(new Error("ChunkLoadError: Loading chunk 42 failed"))).toBe(true);
  });

  it("does not classify ordinary application errors as deployment updates", () => {
    expect(isDeploymentChunkError(new Error("Document title is required"))).toBe(false);
  });

  it("allows only one automatic refresh within the recovery window", () => {
    expect(canAutomaticallyRecover(null, 50_000)).toBe(true);
    expect(canAutomaticallyRecover("40000", 50_000)).toBe(false);
    expect(canAutomaticallyRecover("10000", 50_000)).toBe(true);
  });
});
