import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync(new URL("../client/src/pages/PersistedPages.tsx", import.meta.url), "utf8");
const viewer = readFileSync(new URL("../client/src/pages/DocumentViewerPage.tsx", import.meta.url), "utf8");

describe("Inline document reader", () => {
  it("opens a document record directly and renders the reader before metadata", () => {
    expect(page).toContain('onClick={() => setLocation(`/documents/${document.id}`)}');
    const detail = page.slice(page.indexOf("export function PersistedDocumentDetailPage"));
    expect(detail).toContain('<InlineDocumentReader');
    expect(detail).toContain('hasOriginal={!!document.fileKey} hasSigned={!!document.completionKey} embedded');
    expect(detail.indexOf("<InlineDocumentReader")).toBeLessThan(detail.indexOf("MESSAGE TO RECIPIENTS"));
    expect(detail.indexOf("<InlineDocumentReader")).toBeLessThan(detail.indexOf("AUDIT TRAIL"));
    expect(detail).not.toContain("> View document</Button>");
    expect(detail).toContain("No PDF saved yet");
  });

  it("prefers the signed PDF, retains version switching and a separate opt-in download", () => {
    expect(viewer).toContain('useState<Version>(hasSigned ? "signed" : "original")');
    expect(viewer).toContain('setVersion("original")');
    expect(viewer).toContain('setVersion("signed")');
    expect(viewer).toContain('<PdfViewer key={url} url={url}/>');
    expect(viewer).toContain('href={url + "&download=1"} download');
    expect(viewer).toContain('className="fd-reader-expand"');
  });
});
