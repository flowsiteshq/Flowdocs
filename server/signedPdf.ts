import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type CompletionField = { fieldType: string; label: string; page: number; x: number; y: number; width: number; height: number; value: string | null; signatureKey?: string | null };
export type CompletionSigner = { name: string; email: string; signedAt: Date | null };

// Standard PDF fonts are WinAnsi; avoid malformed PDFs for unsupported glyphs.
function safeText(value: string) { return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e\xa0-\xff]/g, "?"); }
export async function buildSignedPdf(source: Buffer | Uint8Array, fields: CompletionField[], signers: CompletionSigner[], title: string, readImage: (key: string) => Promise<Buffer | Uint8Array>) {
  const pdf = await PDFDocument.load(source);
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const italic = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(.08,.08,.08);
  for (const field of fields) {
    if (!field.value) continue;
    const page = pdf.getPage(field.page - 1);
    const { width, height } = page.getSize();
    // Prepared field positions are stored as top-left percentages of the page.
    const x = Math.max(0, Math.min(width - 12, width * field.x / 100));
    const top = Math.max(12, Math.min(height, height * (1 - field.y / 100)));
    const maxW = Math.min(width - x, Math.max(20, width * field.width / 600));
    const maxH = Math.min(top, Math.max(12, height * field.height / 800));
    if (field.fieldType === "signature" && field.signatureKey) {
      const bytes = await readImage(field.signatureKey);
      const image = bytes[0] === 0x89 ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
      const size = image.scaleToFit(maxW, maxH);
      page.drawImage(image, { x, y: top - size.height, ...size });
    } else {
      const font = field.fieldType === "signature" ? italic : normal;
      const text = safeText(field.value).slice(0, 4000);
      const size = Math.max(5, Math.min(field.fieldType === "signature" ? 17 : 11, maxH - 2, maxW / Math.max(1, font.widthOfTextAtSize(text, 1))));
      page.drawText(text, { x, y: top - size - 2, size, font, color: ink, maxWidth: maxW, lineHeight: size + 2 });
    }
  }
  let record = pdf.addPage([612, 792]);
  let y = 745;
  const line = (value: string, size = 10, isBold = false) => {
    const font = isBold ? bold : normal;
    const words = safeText(value).split(/\s+/); let text = "";
    const flush = () => { if (y < 50) { record = pdf.addPage([612,792]); y = 745; } record.drawText(text, { x: 48, y, size, font, color: ink }); y -= size + 9; text = ""; };
    for (const word of words) { const next = text ? text + " " + word : word; if (font.widthOfTextAtSize(next, size) > 516 && text) flush(); text = text ? text + " " + word : word; }
    if (text) flush();
  };
  line("FlowDocs | Electronic signature record", 18, true);
  line(`Document: ${title}`, 12, true);
  line(`Completed: ${new Date().toISOString()}`);
  line("Signers", 12, true);
  for (const signer of signers) line(`${signer.name} (${signer.email}) - signed ${signer.signedAt?.toISOString() ?? "unknown"}`);
  line("This record documents electronic signatures; it is not a cryptographic PDF certificate.");
  return Buffer.from(await pdf.save());
}
