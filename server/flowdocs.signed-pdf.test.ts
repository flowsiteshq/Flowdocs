import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildSignedPdf } from "./signedPdf";

describe("completed PDF", () => {
  it("preserves the original pages and adds an electronic signature record", async () => {
    const src = await PDFDocument.create();
    src.addPage(); src.addPage();
    const output = await buildSignedPdf(await src.save(), [{fieldType:"signature",label:"Signature",page:2,x:15,y:70,width:130,height:35,value:"Sample Signer"}], [{name:"Sample Signer",email:"signer@example.test",signedAt:new Date()}], "Sample agreement", async () => { throw new Error("Unexpected image access"); });
    expect((await PDFDocument.load(output)).getPageCount()).toBe(3);
  });
});
