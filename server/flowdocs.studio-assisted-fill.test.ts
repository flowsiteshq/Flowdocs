import {describe,it,expect} from "vitest";
import {createTemplateFill,renderTemplateFill,missingTemplateAnswers,missingSuggestedTerms,applySuggestedTerms,choicesForQuestion,mergeKaiFill} from "../shared/studioTemplateFill";
import {kaiFillRequestSchema,parseKaiFill,parseKaiStudio} from "../shared/kaiStudio";
import {buildStudioPdf} from "./studioPdf";

describe("assisted guided template completion",()=>{
 it("reduces a business NDA to party/purpose and duration decisions after explicit clause review",async()=>{
  const form=createTemplateFill("nda")!;
  const recommendations=missingSuggestedTerms(form);
  expect(recommendations.map(s=>s.key)).toEqual(["confidential","permitted","return","other"]);
  expect(missingTemplateAnswers(form)).toHaveLength(6);
  expect(renderTemplateFill(form)).not.toContain(recommendations[0].text);
  const reviewed=applySuggestedTerms(form,recommendations.map(s=>s.key));
  expect(missingTemplateAnswers(reviewed).map(q=>q.key)).toEqual(["parties","duration"]);
  expect(reviewed.values.duration).toBeUndefined();
  const duration=choicesForQuestion(reviewed,"duration").find(x=>x.label==="3 years")!;
  const complete={...reviewed,values:{...reviewed.values,parties:"Example A and Example B mutually exchange confidential information to evaluate a potential partnership.",duration:duration.value}};
  expect(missingTemplateAnswers(complete)).toHaveLength(0);
  const body=renderTemplateFill(complete);
  expect(body).toContain("3 years from the date of the last signature");
  expect(body).toContain("protected reporting");
  expect((await buildStudioPdf("Example Mutual NDA",body)).pageCount).toBeGreaterThan(1);
 });
 it("never overwrites independently supplied clauses and permits selective review",()=>{
  const form=createTemplateFill("nda")!;
  form.values.confidential="User-approved confidential scope.";
  const next=applySuggestedTerms(form,["confidential","permitted"]);
  expect(next.values.confidential).toBe("User-approved confidential scope.");
  expect(next.values.permitted).toBeTruthy();
  expect(next.values.return).toBeUndefined();
 });
 it("never supplies unconfirmed duration, pricing, renewal or cancellation periods by default",()=>{
  const membership=createTemplateFill("membership")!;
  const filled=applySuggestedTerms(membership,missingSuggestedTerms(membership).map(x=>x.key));
  expect(filled.values.billing).toBeUndefined();
  expect(filled.values.term).toBeUndefined();
  expect(filled.values.renewal).toBeUndefined();
  expect(filled.values.refunds).toBeUndefined();
  expect(choicesForQuestion(membership,"term")).toHaveLength(1);
 });
 it("rejects ambiguous extracted values and unsupported field keys; keeps existing complete answers",()=>{
  const request={templateId:"nda",keys:["parties","duration"]};
  const result=parseKaiFill(JSON.stringify({answers:{parties:"Example A and B; the relationship of Example LLC is not specified.",duration:"3 years after signing",other:"Extra"},questions:["Who is the disclosing party?"]}),request);
  expect(result.answers).toEqual({duration:"3 years after signing"});
  expect(kaiFillRequestSchema.safeParse({templateId:"nda",keys:["invalid"]}).success).toBe(false);
  const form=createTemplateFill("nda")!;
  form.values.parties="Example A and Example B; the company relationship is not specified.";
  form.values.duration="1 year";
  expect(missingTemplateAnswers(form).map(q=>q.key)).toContain("parties");
  const merged=mergeKaiFill(form,{parties:"Example A and Example B mutually exchange information to evaluate a partnership.",duration:"3 years"});
  expect(merged.form.values.duration).toBe("1 year");
  expect(missingTemplateAnswers(merged.form).map(q=>q.key)).not.toContain("parties");
  expect(mergeKaiFill(form,{duration:"3 years"},true).form.values.duration).toBe("3 years");
 });
 it("does not insert uncertainty into Kai's original template plan",()=>{
  const result=parseKaiStudio(JSON.stringify({kind:"template",templateId:"nda",title:"Example NDA",reason:"Fits NDA",answers:{parties:"Party A's role is unclear",duration:"3 years"},questions:["Which parties?"],signers:[{role:"Signer",fields:["signature"]}]}));
  expect(result.kind).toBe("template");
  if(result.kind==="template")expect(result.answers).toEqual({duration:"3 years"});
 });
});
