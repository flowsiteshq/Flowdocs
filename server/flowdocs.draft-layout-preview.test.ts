import {describe,it,expect} from "vitest";
import {PDFDocument,PDFArray,PDFRawStream,decodePDFRawStream} from "pdf-lib";
import {renderDraftLayoutPreview} from "./draftLayoutPreview";
import {defaultBrandKit} from "../shared/brandKit";
import {readFileSync} from "node:fs";
const logo="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAC0lEQVR4nGNgwAUAABoAAbw84EEAAAAASUVORK5CYII=";
const brand={...defaultBrandKit,companyName:"Example company",monogram:"EC",logo};
async function pageContent(bytes:Uint8Array,page:number){
 const pdf=await PDFDocument.load(bytes);const c=pdf.getPage(page).node.Contents();const refs=c instanceof PDFArray?c.asArray():[c];
 return refs.map(ref=>{const stream=pdf.context.lookup(ref);return stream instanceof PDFRawStream?Buffer.from(decodePDFRawStream(stream).decode()).toString():""}).join("\n");
}
describe("read-only prepared document preview",()=>{
 it("renders unsaved branding on the exact requested page while preserving the source",async()=>{
  const pdf=await PDFDocument.create();pdf.addPage([600,800]);pdf.addPage([600,800]);const source=await pdf.save();
  const placements=[{kind:"logo" as const,page:2,x:20,y:30,width:180,height:100}];
  const preview=await renderDraftLayoutPreview(source,brand,placements);
  expect((await PDFDocument.load(preview)).getPageCount()).toBe(2);
  expect(await pageContent(preview,0)).not.toMatch(/\/Image-\d+ Do/);
  expect(await pageContent(preview,1)).toMatch(/\/Image-\d+ Do/);
  expect(await pageContent(source,1)).not.toMatch(/\/Image-\d+ Do/);
  expect(await renderDraftLayoutPreview(source,brand,[])).toEqual(source);
 });
 it("rejects missing logo and invalid placement",async()=>{
  const pdf=await PDFDocument.create();pdf.addPage();const src=await pdf.save();
  await expect(renderDraftLayoutPreview(src,defaultBrandKit,[{kind:"logo",page:1,x:0,y:0,width:100,height:100}])).rejects.toThrow("Upload a company logo");
  await expect(renderDraftLayoutPreview(src,brand,[{kind:"logo",page:1,x:99,y:0,width:100,height:100}])).rejects.toThrow();
 });
 it("uses the same compositor in the ownership-scoped preview and save paths without publishing",()=>{
  const routes=readFileSync(new URL("./routers.ts",import.meta.url),"utf8");
  const db=readFileSync(new URL("./db.ts",import.meta.url),"utf8");
  const body=routes.slice(routes.indexOf("previewLayout: protectedProcedure"),routes.indexOf("fields: protectedProcedure"));
  expect(body).toContain("getDocumentDetail(ctx.user.id,input.id)");
  expect(body).toContain('detail.document.status!=="draft"');
  expect(body).toContain("renderDraftLayoutPreview");
  expect(body).not.toContain("storagePut");
  expect(body).not.toContain("saveDocumentFields");
  expect(db).toContain("renderDraftLayoutPreview(await storageRead(baseKey),brand,placements)");
 });
});
