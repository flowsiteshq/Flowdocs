import {describe,it,expect} from "vitest";
import {applyKaiTemplate,kaiStudioCatalog,parseKaiStudio,kaiSuggestedRoles} from "../shared/kaiStudio";
import {renderTemplateFill,remainingTemplateMarkers} from "../shared/studioTemplateFill";
import {kaiInput} from "./kai";
import {buildStudioPdf} from "./studioPdf";
const signers=[{role:"Provider",fields:["signature","date"]},{role:"Client",fields:["signature","initials"]}];
const template={kind:"template",templateId:"service",title:"Example web agreement",reason:"Service terms",answers:{services:"Website development",fees:"$499",notARealField:"ignore"},questions:["Who is the client?"],signers};
describe("Kai smart document creation",()=>{
 it("provides all eight guided templates and their valid answer keys",()=>{
  expect(kaiStudioCatalog()).toHaveLength(8);
  expect(kaiStudioCatalog().find(t=>t.id==="service")?.fields.map(f=>f.key)).toContain("fees");
 });
 it("validates a recommendation, filters unknown keys, populates facts and leaves missing facts visibly unresolved",()=>{
  const plan=parseKaiStudio(JSON.stringify(template));
  expect(plan.kind).toBe("template");if(plan.kind!=="template")throw Error("Expected template");
  expect(plan.answers).toEqual({services:"Website development",fees:"$499"});
  const form=applyKaiTemplate(plan,"Example provider");
  const body=renderTemplateFill(form);
  expect(body).toContain("Example provider");expect(body).toContain("$499");
  expect(remainingTemplateMarkers(body,"service")).toContain("[Client name and address]");
  expect(kaiSuggestedRoles(plan)).toEqual([{role:"Provider"},{role:"Client"}]);
  expect(()=>parseKaiStudio(JSON.stringify({...template,templateId:"invented"}))).toThrow("Unknown template");
 });
 it("builds a custom draft and rejects unresolved placeholders as free clarification",async()=>{
  const raw={kind:"document",title:"Fictional equipment receipt agreement",reason:"Specialized agreement",reply:"## Parties\nExample A and Example B\n## Item\nA fictional item.",signers};
  const plan=parseKaiStudio(JSON.stringify(raw),true);
  expect(plan.kind).toBe("document");
  if(plan.kind!=="document")throw Error("Expected document");
  expect((await buildStudioPdf(plan.title,plan.reply)).pageCount).toBeGreaterThan(0);
  expect(parseKaiStudio(JSON.stringify({...raw,reply:"## Parties\n[Client name]"})).kind).toBe("clarification");
  expect(()=>parseKaiStudio(JSON.stringify(template),true)).toThrow();
 });
 it("prevents smart generation from being disguised as free discussion or review",()=>{
  const messages=[{role:"user",content:"Draft a service agreement"}];
  expect(kaiInput.safeParse({mode:"draft",action:"generate",studioIntent:"smart",messages}).success).toBe(true);
  expect(kaiInput.safeParse({mode:"draft",action:"discuss",studioIntent:"smart",messages}).success).toBe(false);
  expect(kaiInput.safeParse({mode:"review",action:"generate",studioIntent:"custom",messages}).success).toBe(false);
 });
});
