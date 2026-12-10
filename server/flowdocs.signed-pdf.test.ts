import { describe, expect, it } from "vitest";
import { PDFDocument, PDFArray, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { buildSignedPdf } from "./signedPdf";

describe("completed PDF", () => {
  it("preserves the original pages and adds an electronic signature record", async () => {
    const src = await PDFDocument.create();
    src.addPage(); src.addPage();
    const output = await buildSignedPdf(await src.save(), [{fieldType:"signature",label:"Signature",page:2,x:15,y:70,width:130,height:35,value:"Sample Signer"}], [{name:"Sample Signer",email:"signer@example.test",signedAt:new Date()}], "Sample agreement", async () => { throw new Error("Unexpected image access"); });
    expect((await PDFDocument.load(output)).getPageCount()).toBe(3);
  });
  it("renders the signature image at the persisted field size while maintaining its aspect ratio",async()=>{
    const src=await PDFDocument.create();src.addPage([600,800]);
    const input=await src.save();
    const image=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAC0lEQVR4nGNgwAUAABoAAbw84EEAAAAASUVORK5CYII=","base64");
    const draw=async(width:number,height:number)=>{
      const bytes=await buildSignedPdf(input,[{fieldType:"signature",label:"Signature",page:1,x:20,y:40,width,height,value:"Test",signatureKey:"synthetic"}],[],"QA",async()=>image);
      const pdf=await PDFDocument.load(bytes);
      const contents=pdf.getPage(0).node.Contents();
      const refs=contents instanceof PDFArray?contents.asArray():[contents];
      return refs.map(ref=>{const stream=pdf.context.lookup(ref);return stream instanceof PDFRawStream?Buffer.from(decodePDFRawStream(stream).decode()).toString():"";}).join("\n");
    };
    const small=await draw(100,50);const large=await draw(200,100);
    expect(small).toContain("100 0 0 50 0 0 cm");
    expect(large).toContain("200 0 0 100 0 0 cm");
  });
});
