import {z} from "zod";
import {STUDIO_TEMPLATES} from "./studioTemplates";
import {createTemplateFill,fillQuestions,templateQuestions,type TemplateFill} from "./studioTemplateFill";

export const kaiSignerSchema=z.object({role:z.string().trim().min(1).max(60),fields:z.array(z.enum(["signature","initials","date","text","full name","email","company name","job title","checkbox","number"])).max(10)});
const signerList=z.array(kaiSignerSchema).min(1).max(10);
const common={title:z.string().trim().min(1).max(255),reason:z.string().trim().min(1).max(600),signers:signerList};
export const kaiStudioResultSchema=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("template"),...common,templateId:z.string(),answers:z.record(z.string(),z.string().trim().max(6000)),questions:z.array(z.string().trim().min(1).max(300)).max(10)}),
 z.object({kind:z.literal("document"),...common,reply:z.string().trim().min(1).max(16000)}),
 z.object({kind:z.literal("clarification"),reply:z.string().trim().min(1).max(1600),questions:z.array(z.string().trim().min(1).max(300)).min(1).max(8)})
]);
export type KaiStudioResult=z.infer<typeof kaiStudioResultSchema>;
export type KaiStudioTemplate=Extract<KaiStudioResult,{kind:"template"}>;
export type KaiStudioDocument=Extract<KaiStudioResult,{kind:"document"}>;
export function kaiStudioCatalog(){
 return STUDIO_TEMPLATES.filter(t=>t.id!=="blank").map(t=>({id:t.id,title:t.title,description:t.description,fields:templateQuestions(t.id).map(q=>({key:q.key,label:q.label,hint:q.hint}))}));
}
export function parseKaiStudio(raw:unknown,customOnly=false):KaiStudioResult {
 if(typeof raw!=="string")throw Error("Missing Kai response");
 const result=kaiStudioResultSchema.parse(JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,"").replace(/\s*\x60\x60\x60$/,"")));
 if(result.kind==="template"){
  if(customOnly)throw Error("Expected a custom draft");
  const allowed=new Set(templateQuestions(result.templateId).map(q=>q.key));
  if(!allowed.size||!createTemplateFill(result.templateId))throw Error("Unknown template");
  // Discard unrecognized model-supplied fields, never map them into the agreement.
  const entries=Object.entries(result.answers).filter(([key])=>allowed.has(key));
  if(entries.length>allowed.size)throw Error("Invalid template answers");
  return {...result,answers:Object.fromEntries(entries)};
 }
 if(result.kind==="document"){
  const markers=Array.from(result.reply.matchAll(/\[[^\]\n]{1,240}\]/g),m=>m[0]);
  if(markers.length)return {kind:"clarification",reply:"I need a few details before preparing a complete draft.",questions:markers.slice(0,8).map(m=>"Please clarify: "+m.slice(1,-1))};
 }
 return result;
}
export function applyKaiTemplate(plan:KaiStudioTemplate,company?:string):TemplateFill{
 const form=createTemplateFill(plan.templateId);
 if(!form)throw Error("Template is unavailable");
 for(const q of fillQuestions(form)){
  // Keep the product's built-in safety disclosure unless the user edits it manually.
  if(q.key==="billingDisclosure")continue;
  const value=plan.answers[q.key]?.trim();if(value)form.values[q.key]=value;
  else if(q.autofill==="company"&&company?.trim()&&!form.values[q.key])form.values[q.key]=company.trim();
 }
 return form;
}
export function kaiSuggestedRoles(plan:KaiStudioTemplate|KaiStudioDocument){return plan.signers.map(s=>({role:s.role}));}
