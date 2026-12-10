import { describe, expect, it } from "vitest";
import { documentFilterFromSearch, documentFilterPath, documentFilters } from "../shared/documentFilters";

describe("Document status navigation", () => {
  it.each(documentFilters)("round-trips the %s filter through the document URL", filter => {
    const url = new URL(documentFilterPath(filter), "https://myflowdoc.com");
    expect(url.pathname).toBe("/documents");
    expect(documentFilterFromSearch(url.search)).toBe(filter);
  });
  it("safely defaults unknown and missing status filters to all documents", () => {
    expect(documentFilterFromSearch("")).toBe("all");
    expect(documentFilterFromSearch("?status=unknown")).toBe("all");
    expect(documentFilterFromSearch("?status=")).toBe("all");
  });
});
