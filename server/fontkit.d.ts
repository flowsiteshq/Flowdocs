declare module "fontkit" {
  type PdfFontkit = Parameters<import("pdf-lib").PDFDocument["registerFontkit"]>[0];
  type CompatibleFont = ReturnType<PdfFontkit["create"]>;
  type CompatibleSubset = ReturnType<CompatibleFont["createSubset"]>;
  export type Font = Omit<CompatibleFont, "createSubset"> & {
    createSubset(): Omit<CompatibleSubset, "encodeStream"> & { encode(): Uint8Array };
  };
  export function create(bytes: Uint8Array, postscriptName?: string): Font;
}
