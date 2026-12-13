import { describe, expect, it } from "vitest";
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { create as createFont } from "fontkit";
import { buildStudioPdf } from "./studioPdf";
import { buildSignedPdf } from "./signedPdf";
import { designFonts, wrapPdf, pdfTextWidth } from "./pdfDesign";
import { layoutPdfLine } from "./pdfText";
import { brandKitSchema, defaultBrandKit, sealUsesCurvedText } from "../shared/brandKit";

function content(pdf: PDFDocument) {
  return pdf.getPages().map(page => {
    const contents=page.node.Contents();
    const refs=contents instanceof PDFArray?contents.asArray():[contents];
    return refs.map(ref=>{const stream=pdf.context.lookup(ref);return stream instanceof PDFRawStream?Buffer.from(decodePDFRawStream(stream).decode()).toString():"";}).join("\n");
  }).join("\n");
}

function embeddedFonts(pdf: PDFDocument) {
  return pdf.context.enumerateIndirectObjects().flatMap(([,object])=>{
    if(!(object instanceof PDFDict))return [];
    const ref=object.get(PDFName.of("FontFile2"));
    if(!ref)return [];
    const stream=pdf.context.lookup(ref);
    return stream instanceof PDFRawStream?[{font:createFont(decodePDFRawStream(stream).decode()),name:object.get(PDFName.of("FontName"))?.toString()??""}]:[];
  });
}

describe("multilingual PDF documents",()=>{
  it("embeds valid compact Chinese glyph subsets and keeps signer names in the PDF",async()=>{
    const result=await buildStudioPdf("服务协议","## 项目内容\n服务商：上海示例公司\n客户：张伟\n总价：900 USD。项目将在30天内完成。",undefined,["张伟"]);
    const pdf=await PDFDocument.load(result.bytes),streams=content(pdf),fonts=embeddedFonts(pdf);
    expect(pdf.getPageCount()).toBe(2);
    expect(result.signingFields).toHaveLength(2);
    expect(result.bytes.length).toBeLessThan(150_000);
    expect(streams).toContain(`/ActualText ${PDFHexString.fromText("服务协议")}`);
    expect(streams).toContain(`/ActualText ${PDFHexString.fromText("Signer 1 — 张伟")}`);
    const chinese=fonts.find(entry=>entry.name.includes("NotoSansSC"))?.font;
    expect(chinese).toBeDefined();
    // This checks the embedded font itself: fontkit 1.x produced corrupt glyf
    // data even though its PDFs opened and the ToUnicode text looked correct.
    expect(chinese!.numGlyphs).toBeGreaterThan(15);
    for(let id=1;id<chinese!.numGlyphs;id++){
      const glyph=chinese!.getGlyph(id);
      expect(glyph.path.toSVG().length).toBeGreaterThan(10);
      expect(glyph.bbox.maxX).toBeLessThanOrEqual(1500);
      expect(glyph.bbox.minX).toBeGreaterThanOrEqual(-500);
    }
  });

  it("shapes Arabic joining forms and marks while preserving Latin and numeric runs",async()=>{
    const text="مُحَمَّد يوقع الاتفاقية (Example LLC) بمبلغ 900 USD.";
    const pdf=await PDFDocument.create(),fonts=await designFonts(pdf,text);
    const layout=layoutPdfLine(text,fonts.regular,12);
    expect(layout.rtl).toBe(true);
    const name=layout.runs.find(run=>run.text==="مُحَمَّد")!;
    const shaped=name.font.raw!.layout(name.text);
    expect(shaped.glyphs.every(glyph=>glyph.id>0)).toBe(true);
    expect(shaped.glyphs.some(glyph=>glyph.codePoints.length===1&&glyph.id!==name.font.raw!.glyphForCodePoint(glyph.codePoints[0]).id)).toBe(true);
    expect(shaped.positions.some(position=>position.xAdvance===0&&position.yOffset!==0)).toBe(true);
    expect(layout.runs.find(run=>run.text.includes("Example LLC"))?.level!%2).toBe(0);
    expect(layout.runs.find(run=>run.text.includes("900"))?.level!%2).toBe(0);
    // Resolved odd-level parentheses are mirrored before run reversal.
    expect(layout.runs.find(run=>run.start===text.indexOf(")"))?.text).toContain("(");
    const result=await buildStudioPdf("اتفاقية خدمات",text,undefined,["محمد أحمد"]);
    const output=await PDFDocument.load(result.bytes);
    expect(content(output)).toContain(`/ActualText ${PDFHexString.fromText(text)}`);
    expect(embeddedFonts(output).filter(entry=>entry.name.includes("Arabic")).length).toBeGreaterThan(0);
  });

  it("wraps unspaced Chinese and grapheme clusters inside the available width",async()=>{
    const text="中文文件内容".repeat(30),pdf=await PDFDocument.create(),fonts=await designFonts(pdf,text);
    const lines=wrapPdf(text,fonts.regular,11,93);
    expect(lines.length).toBeGreaterThan(10);
    expect(lines.join("")).toBe(text);
    expect(lines.every(line=>pdfTextWidth(line,fonts.regular,11)<=93)).toBe(true);
    const accented=wrapPdf("Cafe\u0301".repeat(20),fonts.regular,11,70);
    expect(accented.every(line=>!new RegExp("^\\p{M}","u").test(line))).toBe(true);
  });

  it("keeps non-Latin signed values and completion records instead of question marks",async()=>{
    const source=await buildStudioPdf("双语协议","服务条款 / Terms");
    const result=await buildSignedPdf(source.bytes,[{fieldType:"signature",label:"Signature",page:1,x:10,y:50,width:200,height:40,value:"张伟"}],
      [{name:"张伟",email:"zhang@example.test",signedAt:new Date("2026-12-13T12:00:00Z")},{name:"محمد أحمد",email:"alex@example.test",signedAt:new Date("2026-12-13T12:00:00Z")}],"双语协议",async()=>{throw new Error("No image expected");});
    const pdf=await PDFDocument.load(result),streams=content(pdf);
    expect(pdf.getPageCount()).toBe(2);
    expect(streams).toContain(`/ActualText ${PDFHexString.fromText("张伟")}`);
    expect(streams).toContain(`/ActualText ${PDFHexString.fromText("محمد أحمد")}`);
  });

  it("accepts multilingual branding and keeps connected seal lettering consistent",async()=>{
    const chinese=brandKitSchema.parse({...defaultBrandKit,companyName:"上海示例公司",monogram:"示例",showSeal:true,style:"stamp"});
    expect((await buildStudioPdf("服务协议","测试内容",chinese)).pageCount).toBe(1);
    const arabic=brandKitSchema.parse({...defaultBrandKit,companyName:"شركة المثال",monogram:"م",showSeal:true,curvedText:true});
    expect(sealUsesCurvedText(arabic)).toBe(false);
    expect((await buildStudioPdf("اتفاقية","شروط الاتفاقية",arabic)).pageCount).toBe(1);
  });

  it("rejects unsupported characters with a recoverable explanation",async()=>{
    await expect(buildStudioPdf("Example","Unsupported character: 😀")).rejects.toMatchObject({code:"UNSUPPORTED_PDF_TEXT",characters:["😀"]});
    await expect(buildStudioPdf("Example","Unsupported character: 😀")).rejects.toThrow("Your draft text has not been changed");
  });

  it("covers Greek, Cyrillic, and Hebrew while keeping ordinary Latin exports lightweight",async()=>{
    const result=await buildStudioPdf("Ελληνικά — Кириллица","Καλημέρα κόσμε.\nПривет, мир.\nמסמך לדוגמה");
    const pdf=await PDFDocument.load(result.bytes),streams=content(pdf);
    for(const line of ["Ελληνικά — Кириллица","Καλημέρα κόσμε.","Привет, мир.","מסמך לדוגמה"])
      expect(streams).toContain(`/ActualText ${PDFHexString.fromText(line)}`);
    expect(result.pageCount).toBe(1);
    const english=await PDFDocument.load((await buildStudioPdf("O’Connor — café","Ordinary document text.")).bytes);
    expect(embeddedFonts(english)).toHaveLength(0);
  });
});
