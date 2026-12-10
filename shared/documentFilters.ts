export const documentFilters = ["all", "draft", "pending", "completed", "declined", "void"] as const;
export type DocumentFilter = (typeof documentFilters)[number];

export function documentFilterFromSearch(search: string): DocumentFilter {
  const status = new URLSearchParams(search).get("status");
  return documentFilters.find(filter => filter === status) ?? "all";
}

export function documentFilterPath(filter: DocumentFilter): string {
  return filter === "all" ? "/documents" : "/documents?status=" + filter;
}
