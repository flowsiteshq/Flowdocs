# FlowDocs PDF fallback fonts

These fonts are application assets. They are loaded only on the server when a
document needs characters outside its standard PDF font. No request for a font
or document text is sent to a font CDN. `scripts/copy-pdf-fonts.mjs` copies this
directory next to the bundled server during `pnpm build`.

## Sources and licenses

- **Noto Sans Regular/Bold 2.004**, **Noto Sans Arabic Regular/Bold 2.005**, and
  **Noto Sans Hebrew Regular/Bold 3.000** are from the Noto core distribution
  installed in the build workspace. Upstream: https://github.com/notofonts/noto-fonts
  (previously https://github.com/googlei18n/noto-fonts). The accompanying upstream
  copyright and SIL Open Font License 1.1 are in `LICENSE-NOTO-CORE.txt`.
- **Noto Sans SC Regular 2.004-H2** was instanced at weight 400 from Google's
  `NotoSansSC[wght].ttf` with FontTools. Its embedded style names were set to
  Regular, and its glyph outlines remain TrueType outlines. Source:
  https://github.com/google/fonts/tree/main/ofl/notosanssc.
  The original source SHA-256 and bundled font hashes are in `manifest.json`.
  Its SIL Open Font License 1.1 is in `LICENSE-NOTO-SC.txt`.

Files are gzip-compressed raw TrueType fonts (gzip timestamp 0), not WOFF files.
The server caches the decompressed source and embeds only the glyphs a PDF uses.
The full Chinese source is included so production can render names and body
text without a network dependency. The total compressed asset size is about
6.7 MiB; ordinary exported documents contain much smaller font subsets.

## Rendering behavior

- Existing supported Latin documents retain Helvetica/Times and their original
  page geometry. Noto Sans adds extended Latin, Greek, and Cyrillic coverage.
- Arabic and Hebrew use OpenType shaping, Unicode bidi run ordering, mirrored
  punctuation, and positioned combining marks. Paragraph alignment follows
  the first strong direction and keeps that direction across wrapped lines.
- The Chinese face covers common simplified/traditional Chinese and many
  Japanese characters. It uses Chinese glyph forms. It does not cover every
  Unicode ideograph, Korean syllable, emoji, or every writing system.
- Text remains selectable PDF text. Logical text is also recorded in an
  `ActualText` marked-content span for each nonstandard or bidirectional line.
  Copy/paste ordering still depends on the PDF reader's bidi handling.
- Character coverage is checked before generating a new document. Unsupported
  characters produce a clear error identifying their code points. FlowDocs
  never substitutes question marks or transliterates a signer's name.
- Company seals use straight connected Arabic/Hebrew lettering in both preview
  and PDF, because placing isolated characters around a circle breaks joining.

## Compatibility and verification

`fontkit` is pinned to 2.0.4. A small adapter maps its subset byte encoder to the
stream API expected by pdf-lib 1.17.1. The older pdf-lib fontkit fork produced
malformed subsets for the modern Chinese font; merely opening the PDF and
checking extracted text did not detect the missing rendered glyphs. Regression
tests therefore read the embedded subset and inspect the actual glyph paths,
as well as checking the PDF text and page count.

`bidi-js` is pinned to 1.0.3. That version's `getMirroredCharactersMap` accepts the
levels array, although its README shows the full embedding object. The mixed
Arabic/Latin/number regression checks mirrored parentheses explicitly.

The focused tests are in `server/flowdocs.pdf-language.test.ts`. They cover
Chinese subsets, Arabic joins and vowel positioning, bounded unspaced wrapping,
multilingual signer values/records, branding, and unsupported-character errors.
