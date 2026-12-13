export function documentPageCount(value: number | null | undefined) {
  return Number.isFinite(value) && Number(value) > 0 ? Math.floor(Number(value)) : 1;
}

export function clampDocumentPage(page: number, pageCount: number) {
  const count = documentPageCount(pageCount);
  return Math.max(1, Math.min(count, Number.isFinite(page) ? Math.floor(page) : 1));
}

export function adjacentDocumentPage(page: number, direction: -1 | 1, pageCount: number) {
  return clampDocumentPage(clampDocumentPage(page, pageCount) + direction, pageCount);
}
