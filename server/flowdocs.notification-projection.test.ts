import { describe, expect, it } from "vitest";
import { notificationForDocumentEvent } from "../shared/notificationProjection";

describe("Flowdocs notification event projection", () => {
  it.each([
    ["signature_uploaded", "Signature uploaded"],
    ["signed", "Signature completed"],
    ["completed", "Document completed"],
  ])("projects %s into a signing inbox event", (eventType, title) => {
    expect(notificationForDocumentEvent({ eventType, detail: "Document activity" }, 42)).toMatchObject({ category: "signing", title, destination: "/documents/42" });
  });

  it("keeps document preparation events in the document activity category", () => {
    expect(notificationForDocumentEvent({ eventType: "fields_updated", detail: "Fields prepared" }, 42)).toMatchObject({ category: "document", title: "Signing fields updated" });
  });
});
