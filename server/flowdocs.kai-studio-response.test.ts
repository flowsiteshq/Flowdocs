import {describe,it,expect} from "vitest";
import {parseKaiStudio,parseKaiFill,applyKaiTemplate} from "../shared/kaiStudio";
import {missingTemplateAnswers,renderTemplateFill} from "../shared/studioTemplateFill";

describe("Kai Studio response recovery without inventing facts",()=>{
 it("recovers a sparse NDA recommendation and keeps unknown facts unresolved",()=>{
  const result=parseKaiStudio(JSON.stringify({kind:"template",templateId:"nda",title:"MyDojo NDA",answers:{parties:"MyDojo and Example Supplier",duration:null},partialAnswers:null,questions:null,signers:null}));
  expect(result.kind).toBe("template");
  if(result.kind!=="template")throw Error("Expected a free template recommendation");
  expect(result.answers).toEqual({parties:"MyDojo and Example Supplier"});
  expect(result.signers).toEqual([{role:"Signer",fields:["signature","date"]}]);
  expect(result.questions).toEqual([]);
  const form=applyKaiTemplate(result);
  expect(renderTemplateFill(form)).toContain("MyDojo and Example Supplier");
  expect(missingTemplateAnswers(form).map(q=>q.key)).toContain("duration");
  expect(form.values.duration??"").toBe("");
 });

 it("preserves a completed body exactly while repairing omitted display labels and field aliases",()=>{
  const body="## Parties\nExample A and Example B.\n\n## Purpose\nEvaluate a fictional collaboration.\n\n## Acceptance\nSignatures follow below.";
  const result=parseKaiStudio(JSON.stringify({kind:"document",reply:body,signers:[{role:"Client",fields:["full_name","SIGNATURE","signature_date","date"]}]}),true);
  expect(result).toMatchObject({kind:"document",title:"Agreement draft",reply:body,signers:[{role:"Client",fields:["full name","signature","date"]}]});
  expect(JSON.stringify(result)).not.toContain("@example");
 });

 it("recovers a focused clarification as clarification, never a paid document",()=>{
  const reply="Who will receive MyDojo’s confidential information?";
  expect(parseKaiStudio(JSON.stringify({kind:"clarification",reply,questions:null}))).toEqual({kind:"clarification",reply,questions:[reply]});
  expect(parseKaiStudio(JSON.stringify({kind:"clarification",reply,questions:reply}))).toEqual({kind:"clarification",reply,questions:[reply]});
  expect(()=>parseKaiStudio(JSON.stringify({kind:"clarification",reply:"I need more information.",questions:null}))).toThrow();
 });

 it("keeps targeted-fill supplied facts and ignores nulls without filling unrelated sections",()=>{
  const result=parseKaiFill(JSON.stringify({answers:{parties:"MyDojo and Example Supplier",duration:null,fees:"Never import an unrelated field"},partialAnswers:null,questions:null}),{templateId:"nda",keys:["parties","duration"]});
  expect(result).toEqual({answers:{parties:"MyDojo and Example Supplier"},questions:[],partialAnswers:undefined});
 });

 it("still rejects malformed content, unknown templates, unknown fields and non-text facts",()=>{
  const template={kind:"template",templateId:"nda",answers:{},questions:[],signers:[{role:"Client",fields:["signature"]}]};
  expect(()=>parseKaiStudio(JSON.stringify({...template,templateId:"unknown"}))).toThrow("Unknown template");
  expect(()=>parseKaiStudio(JSON.stringify({...template,answers:{duration:3}}))).toThrow();
  expect(()=>parseKaiStudio(JSON.stringify({...template,signers:[{role:"Client",fields:["bank_account"]}]}))).toThrow();
  expect(()=>parseKaiStudio(JSON.stringify({...template,kind:"document",reply:null}))).toThrow();
  expect(()=>parseKaiStudio(JSON.stringify(template),true)).toThrow("Expected a custom draft");
  expect(()=>parseKaiStudio('{"kind":"document","reply":"unfinished')).toThrow();
  expect(()=>parseKaiStudio(JSON.stringify([]))).toThrow();
  expect(()=>parseKaiFill(JSON.stringify({answers:{duration:3}}),{templateId:"nda",keys:["duration"]})).toThrow();
 });

 it("continues to treat unresolved placeholders as a free clarification",()=>{
  const result=parseKaiStudio(JSON.stringify({kind:"document",reply:"## Parties\nMyDojo and [Recipient name]."}),true);
  expect(result).toEqual({kind:"clarification",reply:"I need a few details before preparing a complete draft.",questions:["Please clarify: Recipient name"]});
 });
});
