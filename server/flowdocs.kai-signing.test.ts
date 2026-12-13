import {describe,it,expect} from "vitest";
import {PDFDocument} from "pdf-lib";
import {blankKaiSigner,captureKaiSigner,kaiSigningPrompt,kaiSignersSchema,quickSigningFields} from "../shared/kaiSigning";
import {buildStudioPdf} from "./studioPdf";
import {isFieldGeometryInBounds} from "../shared/fieldGeometry";
import {studioInput} from "./studio";
describe("Kai signature preparation",()=>{
 it("collects literal recipient details without treating send requests as names",()=>{
  const initial=[blankKaiSigner()];
  expect(captureKaiSigner(initial,"Send the agreement out for signing")).toBeNull();
  const named=captureKaiSigner(initial,"Example Person")!;
  expect(kaiSigningPrompt(named)).toContain("exact email address");
  const complete=captureKaiSigner(named,"example@example.test")!;
  expect(complete).toEqual([{name:"Example Person",email:"example@example.test"}]);
  expect(kaiSignersSchema.safeParse(complete).success).toBe(true);
  expect(kaiSigningPrompt(complete)).toContain("Nothing has been sent");
  expect(captureKaiSigner(complete,"add another signer")).toHaveLength(2);
  expect(captureKaiSigner(initial,"Example Person, example dot person at example dot test")).toEqual([{name:"Example Person",email:"example.person@example.test"}]);
  expect(kaiSignersSchema.safeParse([...complete,...complete]).success).toBe(false);
 });
 it("creates a signature page with required signature and date fields per signer",async()=>{
  const pdf=await buildStudioPdf("Fictional agreement","Example terms for software QA.",undefined,["Example Student","Example Provider"]);
  expect((await PDFDocument.load(pdf.bytes)).getPageCount()).toBe(2);
  expect(pdf.signingFields).toHaveLength(4);
  expect(pdf.signingFields.every(f=>f.page===2&&f.isRequired&&isFieldGeometryInBounds(f))).toBe(true);
  expect(pdf.signingFields.map(f=>f.draftSignerOrder)).toEqual([1,1,2,2]);
  const many=quickSigningFields(4,10);
  expect(many.at(-1)?.page).toBe(7);
  expect(many.every(isFieldGeometryInBounds)).toBe(true);
 });
 it("prepares new or existing drafts only with explicit intent and validated recipient identities",()=>{
  const input={title:"Test agreement",body:"Test terms",prepare:true,quickSigners:[{name:"Example Person",email:"example@example.test"}]};
  expect(studioInput.safeParse(input).success).toBe(true);
  expect(studioInput.safeParse({...input,id:12}).success).toBe(true);
  expect(studioInput.safeParse({...input,prepare:false}).success).toBe(false);
 });
});
