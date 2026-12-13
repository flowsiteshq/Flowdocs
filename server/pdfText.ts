import { readFile } from "node:fs/promises";
import { gunzip } from "node:zlib";
import { promisify } from "node:util";
import { Readable } from "node:stream";
import { create as createFont, type Font as OpenTypeFont } from "fontkit";
import bidiFactory from "bidi-js";
import {
  PDFDocument, PDFFont, PDFHexString, PDFName, PDFOperator, PDFOperatorNames,
  PDFPage, beginText, endText, pushGraphicsState, popGraphicsState,
  setFillingRgbColor, setFontAndSize, setTextMatrix, showText,
  translate, rotateDegrees, type RGB, type Rotation,
} from "pdf-lib";

const bidi = bidiFactory();
const inflate = promisify(gunzip);
type PdfFontkit=Parameters<PDFDocument["registerFontkit"]>[0];
// pdf-lib expects fontkit 1.x's stream API. fontkit 2 fixes malformed subsets
// from modern TrueType fonts; bridge its byte encoder without changing glyph IDs.
const compatibleFontkit:PdfFontkit={create(bytes){
  const font=createFont(bytes),createSubset=font.createSubset.bind(font);
  Object.defineProperty(font,"createSubset",{value:()=>{
    const subset=createSubset();
    return Object.assign(subset,{encodeStream:()=>Readable.from([subset.encode()])});
  }});
  return font as unknown as ReturnType<PdfFontkit["create"]>;
}};
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const control = /^[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]+$/;
const ignorable = /^[\u200b-\u200d\u2060\ufeff\ufe00-\ufe0f]$/;
const arabic = new RegExp("\\p{Script=Arabic}", "u");
const hebrew = new RegExp("\\p{Script=Hebrew}", "u");
const rtl = new RegExp("[\\p{Script=Arabic}\\p{Script=Hebrew}]", "u");
const cjk = new RegExp("[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}\\u2e80-\\u33ff\\uf900-\\ufaff\\uff00-\\uffef]", "u");

export const normalizePdfText = (value: string) => value.normalize("NFC")
  .replace(/\t/g, "    ").replace(/[\u00a0\u202f]/g, " ")
  .replace(/\u2011/g, "-").replace(/\u2212/g, "-");

export class UnsupportedPdfTextError extends Error {
  readonly code = "UNSUPPORTED_PDF_TEXT";
  constructor(readonly characters: string[]) {
    const detail = characters.slice(0, 5).map(char => `${JSON.stringify(char)} (U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")})`).join(", ");
    super(`This PDF font does not support these characters: ${detail}. Edit those characters or upload a PDF that already contains them. Your draft text has not been changed.`);
    this.name = "UnsupportedPdfTextError";
  }
}

type FontFace = { pdf: PDFFont; raw?: OpenTypeFont; coverage: Set<number> };
type FontFamily = { standard: FontFace; fallbacks: FontFace[] };
const families = new WeakMap<PDFFont, FontFamily>();
const pageFontNames = new WeakMap<PDFPage, Map<PDFFont, PDFName>>();
const fontSources = new Map<string, Promise<{ bytes: Uint8Array; raw: OpenTypeFont }>>();

async function source(name: string) {
  let pending = fontSources.get(name);
  if (!pending) {
    // Fonts are compressed on disk and parsed once per server process.
    pending = readFile(new URL(`./fonts/${name}.ttf.gz`, import.meta.url)).then(bytes=>inflate(bytes)).then(bytes => ({ bytes, raw: createFont(bytes) }));
    fontSources.set(name, pending);
    pending.catch(() => fontSources.delete(name));
  }
  return pending;
}

const face = (pdf: PDFFont, raw?: OpenTypeFont): FontFace => ({ pdf, raw, coverage: new Set(pdf.getCharacterSet()) });
const supported = (font: FontFace, text: string) => Array.from(text).every(char => font.coverage.has(char.codePointAt(0)!) || (!!font.raw && ignorable.test(char)));

/** Only load and embed fallback families needed by this document. No font network calls at runtime. */
export async function preparePdfText(pdf: PDFDocument, fonts: { regular: PDFFont; bold: PDFFont; display: PDFFont; italic?: PDFFont }, content: string) {
  const standard = face(fonts.regular);
  const text = normalizePdfText(content).replace(/[\r\n]/g, "");
  for (const font of Object.values(fonts)) families.set(font, { standard: face(font), fallbacks: [] });
  if (Array.from(text).every(char => supported(standard, char) || control.test(char))) return;
  pdf.registerFontkit(compatibleFontkit);
  const names = ["NotoSans"];
  if (arabic.test(text)) names.push("NotoSansArabic");
  if (hebrew.test(text)) names.push("NotoSansHebrew");
  if (cjk.test(text)) names.push("NotoSansSC");
  const embedded = new Map<string, FontFace>();
  const load = async (name: string) => {
    if (!embedded.has(name)) {
      const { bytes, raw } = await source(name);
      embedded.set(name, face(await pdf.embedFont(bytes, { subset: true }), raw));
    }
    return embedded.get(name)!;
  };
  for (const [style, font] of Object.entries(fonts)) {
    const weight = style === "bold" || style === "display" ? "Bold" : "Regular";
    const fallbacks = await Promise.all(names.map(name => load(`${name}-${name === "NotoSansSC" ? "Regular" : weight}`)));
    families.set(font, { standard: face(font), fallbacks });
  }
  const missing = new Set<string>();
  for (const char of text) {
    if (control.test(char) || ignorable.test(char)) continue;
    const family = families.get(fonts.regular)!;
    if (![family.standard, ...family.fallbacks].some(font => supported(font, char))) missing.add(char);
  }
  if (missing.size) throw new UnsupportedPdfTextError(Array.from(missing));
}

type TextRun = { text: string; font: FontFace; level: number; start: number; end: number; width: number };
export type PdfLineLayout = { text: string; rtl: boolean; width: number; runs: TextRun[] };

/** Bidi reorders runs; OpenType shapes logical text within each run, preserving joining context. */
export function layoutPdfLine(value: string, font: PDFFont, size: number, direction?: "ltr" | "rtl"): PdfLineLayout {
  const text = normalizePdfText(value);
  const family = families.get(font) ?? { standard: face(font), fallbacks: [] };
  if (direction !== "rtl" && !rtl.test(text) && supported(family.standard, text)) {
    return { text, rtl: false, width: font.widthOfTextAtSize(text, size), runs: [{ text, font: family.standard, level: 0, start: 0, end: text.length - 1, width: font.widthOfTextAtSize(text, size) }] };
  }
  const levels = bidi.getEmbeddingLevels(text, direction);
  // bidi-js 1.0.3 takes the levels array here (its README shows the enclosing object).
  const mirrored = bidi.getMirroredCharactersMap(text, levels.levels);
  const logical: TextRun[] = [];
  for (const part of Array.from(graphemes.segment(text))) {
    if (control.test(part.segment)) continue;
    let offset=0;
    const display = Array.from(part.segment).map(char => {const replacement=mirrored.get(part.index+offset)??char;offset+=char.length;return replacement;}).join("");
    const selected = [family.standard, ...family.fallbacks].find(candidate => supported(candidate, display));
    if (!selected) throw new UnsupportedPdfTextError(Array.from(part.segment));
    const level = levels.levels[part.index] ?? 0;
    const previous = logical[logical.length - 1];
    if (previous && previous.font.pdf === selected.pdf && previous.level === level && previous.end + 1 === part.index) {
      previous.text += display;
      previous.end = part.index + part.segment.length - 1;
    } else logical.push({ text: display, font: selected, level, start: part.index, end: part.index + part.segment.length - 1, width: 0 });
  }
  const order = bidi.getReorderedIndices(text, levels);
  const rank = new Map<number, number>(order.map((index: number, position: number) => [index, position]));
  const runs = logical.sort((a, b) => Math.min(rank.get(a.start) ?? 0, rank.get(a.end) ?? 0) - Math.min(rank.get(b.start) ?? 0, rank.get(b.end) ?? 0));
  for (const run of runs) run.width = run.font.raw
    ? run.font.raw.layout(run.text).positions.reduce((sum, position) => sum + position.xAdvance, 0) * size / run.font.raw.unitsPerEm
    : run.font.pdf.widthOfTextAtSize(run.text, size);
  return { text, rtl: !!((levels.paragraphs[0]?.level ?? 0) & 1), width: runs.reduce((sum, run) => sum + run.width, 0), runs };
}

export const pdfTextWidth = (text: string, font: PDFFont, size: number) => layoutPdfLine(text, font, size).width;
export const pdfTextDirection = (text: string): "ltr" | "rtl" => (bidi.getEmbeddingLevels(text).paragraphs[0]?.level ?? 0) & 1 ? "rtl" : "ltr";

/** Draw positioned glyphs so Arabic vowel marks and other combining marks keep their OpenType offsets. */
export function drawPdfText(page: PDFPage, text: string, options: { x: number; y: number; size: number; font: PDFFont; color: RGB; rotate?: Rotation; maxWidth?: number; align?: "start" | "left"; direction?: "ltr" | "rtl" }) {
  const layout = layoutPdfLine(text, options.font, options.size, options.direction);
  if (!layout.text) return;
  if (layout.runs.length === 1 && !layout.runs[0].font.raw && !layout.rtl) {
    page.drawText(layout.text, options);
    return;
  }
  const x = options.x + (layout.rtl && options.align === "start" && options.maxWidth ? Math.max(0, options.maxWidth - layout.width) : 0);
  const angle = options.rotate ? options.rotate.angle * (options.rotate.type === "radians" ? 180 / Math.PI : 1) : 0;
  const operators = [pushGraphicsState(), translate(x, options.y), rotateDegrees(angle),
    PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [PDFName.of("Span"), `<< /ActualText ${PDFHexString.fromText(layout.text)} >>`]),
    setFillingRgbColor(options.color.red, options.color.green, options.color.blue), beginText()];
  let pen = 0;
  for (const run of layout.runs) {
    let names=pageFontNames.get(page);
    if(!names){names=new Map();pageFontNames.set(page,names);}
    let fontKey=names.get(run.font.pdf);
    if(!fontKey){fontKey=page.node.newFontDictionary(run.font.pdf.name,run.font.pdf.ref);names.set(run.font.pdf,fontKey);}
    operators.push(setFontAndSize(fontKey, options.size));
    if (run.font.raw) {
      const shape = run.font.raw.layout(run.text);
      const codes = run.font.pdf.encodeText(run.text).asString().match(/.{4}/g) ?? [];
      if (codes.length !== shape.glyphs.length || shape.glyphs.some(glyph => glyph.id === 0)) throw new UnsupportedPdfTextError(Array.from(run.text));
      const glyphs = shape.positions.map((position, index) => ({ position, code: codes[index] }));
      if ((shape.direction === "rtl") !== !!(run.level & 1)) glyphs.reverse();
      const scale = options.size / run.font.raw.unitsPerEm;
      for (const { position, code } of glyphs) {
        operators.push(setTextMatrix(1, 0, 0, 1, pen + position.xOffset * scale, position.yOffset * scale), showText(PDFHexString.of(code)));
        pen += position.xAdvance * scale;
      }
    } else {
      const display = run.level & 1 ? Array.from(graphemes.segment(run.text)).map(part => part.segment).reverse().join("") : run.text;
      operators.push(setTextMatrix(1, 0, 0, 1, pen, 0), showText(run.font.pdf.encodeText(display)));
      pen += run.width;
    }
  }
  operators.push(endText(), PDFOperator.of(PDFOperatorNames.EndMarkedContent), popGraphicsState());
  page.pushOperators(...operators);
}

