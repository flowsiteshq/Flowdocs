import {z} from "zod";
import {KaiProviderError,KAI_PROVIDER_BUDGET_MS,withinKaiDeadline} from "./kaiDeadline";
export {KaiProviderError} from "./kaiDeadline";
type Action="discuss"|"generate"|"revise";
type Mode="draft"|"review"|"help";
export type KaiConciergeMetadata={title:string;signers:{name:string;email:string}[]};
type Result={kind:"answer"|"clarification"|"document"|"review"|"revision";reply:string;concierge?:KaiConciergeMetadata};
type Message={role:string;content:string};
type Payload={model:string|undefined;store:false;max_completion_tokens:number;messages:Message[];response_format?:unknown};
const schema=z.object({kind:z.enum(["answer","clarification","document","review","revision"]),reply:z.string().trim().min(1).max(16000),concierge:z.object({title:z.string().trim().max(255),signers:z.array(z.object({name:z.string().trim().max(120),email:z.string().trim().max(320)})).max(10)}).optional()});
const allowed=(action:Action,mode:Mode,concierge=false)=>action==="discuss"?["answer","clarification"]:action==="revise"?["revision","clarification","answer"]:[mode==="review"?"review":"document","clarification",...(concierge?["answer"]:[])];
export function kaiResponse(raw:unknown,action:Action,mode:Mode,concierge=false):Result{
 if(typeof raw!=="string")throw new Error("No response");
 const value=schema.parse(JSON.parse(raw.trim().replace(/^\`\`\`(?:json)?\s*/i,"").replace(/\s*\`\`\`$/,"")));
 if(!allowed(action,mode,concierge).includes(value.kind))throw new Error("Unexpected response type");
 return value;
}
// A provider may ignore the requested JSON schema. A complete-looking, explicitly
// identified draft can still be accepted; ambiguous prose must never be billed.
function substantiveDraft(text:string,mode:Mode){
 if(text.length<250||text.length>16000||/^(?:sorry|i (?:can't|cannot|am unable)|unable to|i need|please provide)/i.test(text.trim()))return false;
 if(mode==="review")return /\breview\b/i.test(text.slice(0,180))&&/\b(?:risk|clause|recommendation|issue|consideration)\b/i.test(text);
 return /\b(?:agreement|contract|memorandum|waiver)\b/i.test(text.slice(0,300))&&/\b(?:signature|signed|signing|acceptance)\b/i.test(text)&&(/\n\s*(?:#{1,3}\s|\d+[.)]\s|[A-Z][^\n]{2,70}:\s*\n)/.test(text));
}
function decode(raw:unknown,action:Action,mode:Mode,stop:boolean,concierge=false):Result{
 try{return kaiResponse(raw,action,mode,concierge)}catch(error){
  if(!stop||typeof raw!=="string")throw error;
  const clean=raw.trim();
  // Accept a single fenced JSON object even if the provider introduced it in prose.
  const fenced=clean.match(/\`\`\`(?:json)?\s*(\{[\s\S]*?\})\s*\`\`\`/i);
  if(fenced){try{return kaiResponse(fenced[1],action,mode,concierge)}catch{}}
  const tagged=clean.match(/^(?:KAI_RESULT:\s*)?(DOCUMENT|REVIEW|REVISION|CLARIFICATION|ANSWER)\s*[:\n]\s*([\s\S]+)$/i);
  if(tagged){
   const kind=tagged[1].toLowerCase() as Result["kind"],reply=tagged[2].trim();
   if(allowed(action,mode,concierge).includes(kind)&&reply.length<=16000&&(["answer","clarification"].includes(kind)||substantiveDraft(reply,mode)))return {kind,reply};
   throw error;
  }
  if(!clean||clean.length>16000||/^[{\[]|^\`\`\`/.test(clean))throw error;
  if(action==="discuss")return {kind:"answer",reply:clean};
  if(substantiveDraft(clean,mode))return {kind:action==="revise"?"revision":mode==="review"?"review":"document",reply:clean};
  // A short genuine clarification is safe to return without charging.
  if(clean.length<=1000&&/\?\s*$/.test(clean)&&!/\b(?:signed|sent|emailed)\s+(?:the|your|it)\b/i.test(clean))return {kind:"clarification",reply:clean};
  throw error;
 }
}
export async function requestKaiProviderJson(payload:Payload,key:string,budgetMs=KAI_PROVIDER_BUDGET_MS){
 return withinKaiDeadline(async signal=>{
  const response=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},signal,body:JSON.stringify(payload)});
  if(!response.ok){console.warn("[Kai draft] Provider HTTP",response.status);throw new KaiProviderError("provider_http")}
  const data=await response.json(),choice=data.choices?.[0];
  if(choice?.finish_reason==="length")throw new KaiProviderError("generation_limit");
  if(choice?.finish_reason==="content_filter"||choice?.message?.refusal)throw new KaiProviderError("provider_refusal");
  if(choice?.finish_reason!=="stop")throw new KaiProviderError("generation_incomplete");
  return choice.message?.content as unknown;
 },Math.min(budgetMs,KAI_PROVIDER_BUDGET_MS));
}
// A single complete response may contain recoverable formatting. Do not make a
// second hidden provider request when validation fails: keep the user's input
// and let an explicit retry reuse the same workflow/credit ledger.
export async function requestKaiCompletion(payload:Payload,key:string,action:Action,mode:Mode,budgetMs=KAI_PROVIDER_BUDGET_MS,concierge=false){
 const content=await requestKaiProviderJson(payload,key,budgetMs);
 try{return decode(content,action,mode,true,concierge)}catch(error){
  console.warn("[Kai draft] Response format rejected",JSON.stringify({action,contentType:typeof content,length:typeof content==="string"?content.length:0,error:error instanceof Error?error.name:"UnknownError"}));
  throw new KaiProviderError("response_validation");
 }
}
