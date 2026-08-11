import { describe, expect, it } from "vitest";
import { INTAKE_PROCESSING_DELAY_MS, nextProcessingStage } from "../shared/intakeProcessing";

describe("Flowdocs intake processing transitions", () => {
  it("uses a short, consistent processing delay before each next-question reveal", () => {
    expect(INTAKE_PROCESSING_DELAY_MS).toBe(1150);
  });

  it("reveals the purpose question after the document-name transition", () => {
    expect(nextProcessingStage("name")).toMatchObject({ next: "purpose" });
  });

  it("reveals the recipient question after the purpose transition", () => {
    expect(nextProcessingStage("purpose")).toMatchObject({ next: "recipient" });
  });

  it("reveals the upload-ready state after the recipient transition", () => {
    expect(nextProcessingStage("recipient")).toMatchObject({ next: "ready" });
  });
});
