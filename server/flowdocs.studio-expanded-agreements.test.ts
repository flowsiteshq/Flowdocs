import {describe,it,expect} from "vitest";
import {STUDIO_TEMPLATES,LEGACY_STUDIO_TEMPLATES} from "../shared/studioTemplates";
import {applyKaiTemplate} from "../shared/kaiStudio";
import {createTemplateFill,expandedTemplateFill,renderTemplateFill,missingTemplateAnswers,templateQuestions} from "../shared/studioTemplateFill";
import {buildStudioPdf} from "./studioPdf";
import {readFileSync} from "node:fs";

describe("substantive guided agreements",()=>{
 it("preserves all legacy marker mappings and only upgrades on explicit request",()=>{
  for(const t of LEGACY_STUDIO_TEMPLATES.filter(t=>t.body)){
   const form=createTemplateFill(t.id,t.body)!;
   expect(form.source).toBe(t.body);
   for(const q of missingTemplateAnswers(form))form.values[q.key]="Original "+q.key;
   const original=renderTemplateFill(form);
   expect(expandedTemplateFill({...form,mode:"manual"})).toBeNull();
   expect(expandedTemplateFill({...form,source:form.source+"\nCustom language"})).toBeNull();
   const upgraded=expandedTemplateFill(form)!;
   expect(upgraded.source).toBe(STUDIO_TEMPLATES.find(x=>x.id===t.id)!.body);
   for(const [key,value] of Object.entries(form.values))expect(upgraded.values[key]).toBe(value);
   expect(renderTemplateFill(form)).toBe(original);
   expect(expandedTemplateFill(upgraded)).toBeNull();
   expect(templateQuestions(t.id).filter(q=>t.body.includes(q.marker)).map(q=>q.marker)).toEqual(Array.from(t.body.matchAll(/\[[^\]\n]+\]/g),m=>m[0]));
  }
 });
 it("turns the martial arts example into a full multi-page agreement but asks for missing policies",async()=>{
  const form=applyKaiTemplate({kind:"template",templateId:"membership",title:"Martial Arts School Membership Agreement",reason:"Membership",answers:{business:"Example Martial Arts",member:"Sample Member",service:"Martial arts classes twice a week",access:"Starts December 12, 2026",billing:"$99 registration; $149 per month",renewal:"60-day cancellation notice",responsibilities:"Follow disclosed class rules"},questions:[],signers:[{role:"Member",fields:["signature","date"]},{role:"Studio representative",fields:["signature","date"]}]});
  expect(missingTemplateAnswers(form).map(q=>q.key)).toEqual(["term","cancellationProcedure","refunds","safety"]);
  Object.assign(form.values,{term:"Month-to-month; no fixed minimum term; renewal only as expressly agreed.",cancellationProcedure:"Contact the studio by email at test@example.test; confirm the effective date.",refunds:"Refunds and closure credits handled according to the disclosed membership policy and applicable law.",safety:"Adult classes; follow instructor safety directions."});
  expect(missingTemplateAnswers(form)).toHaveLength(0);
  const body=renderTemplateFill(form);
  expect(body).toContain("$99 registration; $149 per month");
  expect(body).toContain("60-day cancellation notice");
  expect(body).toContain("December 12, 2026");
  expect(body).toContain("Recurring payments and separate authorization");
  expect(body).toContain("not permission to debit a card or bank account");
  expect(body).toContain("Cancellation procedure and notices");
  expect(body).toContain("Refunds, interruptions and membership pauses");
  expect(body).toContain("Participation safety and consent");
  expect(body).toContain("does not itself release liability");
  expect(body).toContain("Studio representative signature / date");
  expect(body.match(/^## \d+\./gm)).toHaveLength(12);
  expect((await buildStudioPdf("Martial Arts School Membership Agreement",body)).pageCount).toBeGreaterThanOrEqual(2);
 });
 it("adds substantive text around the exact original facts for agreement templates",()=>{
  for(const id of ["service","nda","work","membership"]){
   const t=STUDIO_TEMPLATES.find(t=>t.id===id)!;
   const prior=LEGACY_STUDIO_TEMPLATES.find(t=>t.id===id)!;
   expect(t.body.length).toBeGreaterThan(prior.body.length*2);
  }
  const editor=readFileSync(new URL("../client/src/pages/DocumentStudio.tsx",import.meta.url),"utf8");
  expect(editor).toContain("Upgrade to full agreement");
  expect(editor).toContain("updateFill(expandedFill)");
 });
});
