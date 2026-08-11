import { describe, expect, it } from "vitest";
import { INTAKE_PROCESSING_DELAY_MS, nextProcessingStage } from "./intakeProcessing";

describe("Flowdocs intake processing transitions", () => {
  it("uses a short, consistent processing delay before each next-question reveal", () => {
    expect(INTAKE_PROCESSING_DELAY_MS).toBe(1150);
  });

  it("transitions the document name response to the purpose follow-up", () => {
    expect(nextProcessingStage("name")).toMatchObject({ next: "purpose" });
  });

  it("transitions the purpose response to the recipient follow-up", () => {
    expect(nextProcessingStage("purpose")).toMatchObject({ next: "recipient" });
  });

  it("transitions the recipient response to the upload-ready reveal", () => {
    expect(nextProcessingStage("recipient")).toMatchObject({ next: "ready" });
  });
});
