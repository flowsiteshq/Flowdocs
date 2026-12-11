import {describe,it,expect} from "vitest";
import {PDFDocument,PDFArray,PDFRawStream,decodePDFRawStream,degrees} from "pdf-lib";
import {applyCompanySeals} from "./sealPdf";
import {buildStudioPdf} from "./studioPdf";
import {defaultBrandKit} from "../shared/brandKit";
import {sealSquareBox,sealPlacementsSchema} from "../shared/sealPlacement";
const brand={...defaultBrandKit,companyName:"Fictional Studio",monogram:"FS",showSeal:true,border:"braided" as const};
const first={page:1,x:10,y:20,width:120,height:160}, second={page:2,x:40,y:50,width:180,height:240};
async function contents(bytes:Uint8Array,index:number){
 const doc=await PDFDocument.load(bytes);const c=doc.getPage(index).node.Contents();const refs=c instanceof PDFArray?c.asArray():[c];
 return refs.map(ref=>{const s=doc.context.lookup(ref);return s instanceof PDFRawStream?Buffer.from(decodePDFRawStream(s).decode()).toString():<string>""}).join("\n");
}
describe("movable decorative seals",()=>{
 it("uses the same proportional centered box as the preview",()=>{
  expect(sealSquareBox(first,600,800)).toEqual({x:60,top:620,size:120});
  expect(sealSquareBox(second,600,800)).toEqual({x:240,top:370,size:180});
  expect(sealPlacementsSchema.safeParse([{...first,x:95}]).success).toBe(false);
 });
 it("embeds on the selected page and honors size without altering source",async()=>{
  const pdf=await PDFDocument.create();pdf.addPage([600,800]);pdf.addPage([600,800]);const base=await pdf.save();
  const a=await applyCompanySeals(base,brand,[first]),b=await applyCompanySeals(base,brand,[second]);
  expect(await contents(a,0)).toContain("1 0 0 1 60 620 cm");
  expect(await contents(a,1)).not.toContain("60 620 cm");
  expect(await contents(b,0)).not.toContain("60 620 cm");
  expect(await contents(b,1)).toContain("1 0 0 1 240 370 cm");
  expect(await contents(base,0)).not.toContain("60 620 cm");
 });
 it("retains a clean source and reversible automatic placement for Studio drafts",async()=>{
  const generated=await buildStudioPdf("Test document","Fictional body",brand);
  expect(generated.baseBytes).toBeDefined();expect(generated.sealPlacement?.page).toBe(1);
  expect((await PDFDocument.load(generated.baseBytes!)).getPageCount()).toBe(generated.pageCount);
  expect(generated.bytes.length).toBeGreaterThan(generated.baseBytes!.length);
 });
 it("rejects rotated pages and missing pages instead of stamping the wrong location",async()=>{
  const pdf=await PDFDocument.create();pdf.addPage([600,800]).setRotation(degrees(90));const base=await pdf.save();
  await expect(applyCompanySeals(base,brand,[first])).rejects.toThrow("unrotated");
  await expect(applyCompanySeals(base,brand,[second])).rejects.toThrow("unavailable");
 });
});

describe("movable company logo",()=>{
 it("accepts the logo placement kind without breaking older untyped seals",async()=>{
  const pdf=await PDFDocument.create();pdf.addPage([600,800]);pdf.addPage([600,800]);const base=await pdf.save();
  const logo="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAC0lEQVR4nGNgwAUAABoAAbw84EEAAAAASUVORK5CYII=";
  const placement={...second,kind:"logo" as const};
  expect(sealPlacementsSchema.parse([first,placement])).toEqual([first,placement]);
  const output=await applyCompanySeals(base,{...defaultBrandKit,logo},[placement]);
  expect(await contents(output,0)).not.toMatch(/\/Image-\d+ Do/);
  expect(await contents(output,1)).toMatch(/\/Image-\d+ Do/);
  expect(await contents(base,1)).not.toMatch(/\/Image-\d+ Do/);
  await expect(applyCompanySeals(base,defaultBrandKit,[placement])).rejects.toThrow("Upload a company logo");
 });
});
