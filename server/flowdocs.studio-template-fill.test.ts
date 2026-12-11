import {describe,it,expect} from "vitest";
import {STUDIO_TEMPLATES} from "../shared/studioTemplates";
import {createTemplateFill,templateQuestions,renderTemplateFill,remainingTemplateMarkers,autofillTemplate,quickFillTemplate,inferTemplateFill,missingTemplateAnswers,templateFillSchema} from "../shared/studioTemplateFill";
import {buildStudioPdf} from "./studioPdf";
describe("guided starter templates",()=>{
 it("maps every placeholder in every nonblank starter to a guided question and complete PDF",async()=>{
  expect(createTemplateFill("blank")).toBeNull();
  for(const t of STUDIO_TEMPLATES.filter(t=>t.id!=="blank")){
   const questions=templateQuestions(t.id);
   expect(questions.map(q=>q.marker)).toEqual(Array.from(t.body.matchAll(/\[[^\]\n]+\]/g),m=>m[0]));
   const form=createTemplateFill(t.id)!;
   for(const q of missingTemplateAnswers(form))form.values[q.key]="Example "+q.label;
   const body=renderTemplateFill(form);
   expect(remainingTemplateMarkers(body,t.id)).toEqual([]);
   expect(templateFillSchema.safeParse(form).success).toBe(true);
   expect((await buildStudioPdf(t.title,body)).pageCount).toBeGreaterThan(0);
  }
 });
 it("autofills known company/contact data without fabricating addresses or replacing manual answers",()=>{
  const form=createTemplateFill("service")!;
  form.values.provider="My chosen provider";
  const next=autofillTemplate(form,{company:"Saved company",contact:{name:"Example Client",company:"Example Inc",email:"client@example.test"}});
  expect(next.values.provider).toBe("My chosen provider");
  expect(next.values.client).toBe("Example Client\nExample Inc\nclient@example.test");
  expect(next.values.schedule).toBeUndefined();
 });
 it("quick fills aliases, handles multiline text and keeps existing answers unless asked",()=>{
  const form=createTemplateFill("service")!;form.values.client="Existing client";
  const result=quickFillTemplate(form,"Client: New client\nScope: Website project\nIncludes onboarding\nFees: $500 upfront\nUnknown: ignore me");
  expect(result.filled).toBe(2);expect(result.skipped).toBe(1);expect(result.unrecognized).toBe(1);
  expect(result.form.values.services).toBe("Website project\nIncludes onboarding");
  expect(result.form.values.client).toBe("Existing client");
  expect(result.form.values.fees).toBe("$500 upfront");
  expect(quickFillTemplate(form,"Client: New client",true).form.values.client).toBe("New client");
 });
 it("recovers old partially completed templates without overwriting custom wording",()=>{
  const t=STUDIO_TEMPLATES.find(t=>t.id==="service")!;
  const body=t.body.replace("[Provider name and address]","Already entered Corp.");
  const form=inferTemplateFill(t.title,body)!;
  const next=autofillTemplate(form,{company:"Wrong company"});
  expect(renderTemplateFill(next)).toContain("Already entered Corp.");
  expect(renderTemplateFill(next)).not.toContain("Wrong company");
  expect(remainingTemplateMarkers(renderTemplateFill(next),t.id).length).toBeGreaterThan(0);
 });
 it("does not replace markers accidentally inserted in an answer",()=>{
  const form=createTemplateFill("service")!;form.values.provider="[Client name and address]";form.values.client="Example Client";
  expect(renderTemplateFill(form)).toContain("[Client name and address]");
 });
});
