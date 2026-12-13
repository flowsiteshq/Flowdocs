import { describe, expect, it } from "vitest";
import { adjacentDocumentPage, clampDocumentPage, documentPageCount } from "../shared/documentPagination";
import { readFileSync } from "node:fs";

describe("Document Studio page navigation", () => {
  it("normalizes invalid PDF page counts", () => {
    expect(documentPageCount(undefined)).toBe(1);
    expect(documentPageCount(4)).toBe(4);
  });

  it("moves between pages without leaving the PDF page range", () => {
    expect(adjacentDocumentPage(1, -1, 4)).toBe(1);
    expect(adjacentDocumentPage(1, 1, 4)).toBe(2);
    expect(adjacentDocumentPage(3, 1, 4)).toBe(4);
    expect(adjacentDocumentPage(4, 1, 4)).toBe(4);
    expect(clampDocumentPage(99, 4)).toBe(4);
  });

  it("renders direct, previous, and next page controls below the document", () => {
    const source = readFileSync(new URL("../client/src/pages/InteractivePreparePage.tsx", import.meta.url), "utf8");
    for (const text of ["fd-page-navigation", "Previous page", "Next page", "Go directly to document page", "of {pageCount}"]) expect(source).toContain(text);
    expect(source).toContain("pageCount>1&&<nav");
  });

  it("explains how to reach Review & send and offers a one-click signing field", () => {
    const source = readFileSync(new URL("../client/src/pages/InteractivePreparePage.tsx", import.meta.url), "utf8");
    for (const text of ["STEP 3 OF 4 · PLACE FIELDS", "To continue, add a signing field", "Add signature for", "Continue to Review & send", "Add a field to continue"]) expect(source).toContain(text);
  });
});
