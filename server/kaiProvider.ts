import {z} from "zod";
type Action="discuss"|"generate"|"revise";
type Mode="draft"|"review"|"help";
type Result={kind:"answer"|"clarification"|"document"|"review"|"revision";reply:string};
type Message={role:string;content:string};
type Payload={model:string|undefined;store:false;max_completion_tokens:number;messages:Message[];response_format?:unknown};
const schema=z.object({kind:z.enum(["answer","clarification","document","review","revision"]),reply:z.string().trim().min(1).max(16000)});
const allowed=(action:Action,mode:Mode)=>action==="discuss"?["answer","clarification"]:action==="revise"?["revision","clarification","answer"]:[mode==="review"?"review":"document","clarification"];
export function kaiResponse(raw:unknown,action:Action,mode:Mode):Result{
 if(typeof raw!=="string")throw new Error("No response");
 const value=schema.parse(JSON.parse(raw.trim().replace(/^\`\`\`(?:json)?\s*/i,"").replace(/\s*\`\`\`$/,"")));
 if(!allowed(action,mode).includes(value.kind))throw new Error("Unexpected response type");
 return value;
}
// A provider may ignore the requested JSON schema. A complete-looking, explicitly
// identified draft can still be accepted; ambiguous prose must never be billed.
function substantiveDraft(text:string,mode:Mode){
 if(text.length<250||text.length>16000||/^(?:sorry|i (?:can't|cannot|am unable)|unable to|i need|please provide)/i.test(text.trim()))return false;
 if(mode==="review")return /\breview\b/i.test(text.slice(0,180))&&/\b(?:risk|clause|recommendation|issue|consideration)\b/i.test(text);
 return /\b(?:agreement|contract|memorandum|waiver)\b/i.test(text.slice(0,300))&&/\b(?:signature|signed|signing|acceptance)\b/i.test(text)&&(/\n\s*(?:#{1,3}\s|\d+[.)]\s|[A-Z][^\n]{2,70}:\s*\n)/.test(text));
}
function decode(raw:unknown,action:Action,mode:Mode,stop:boolean):Result{
 try{return kaiResponse(raw,action,mode)}catch(error){
  if(!stop||typeof raw!=="string")throw error;
  const clean=raw.trim();
  // Accept a single fenced JSON object even if the provider introduced it in prose.
  const fenced=clean.match(/\`\`\`(?:json)?\s*(\{[\s\S]*?\})\s*\`\`\`/i);
  if(fenced){try{return kaiResponse(fenced[1],action,mode)}catch{}}
  const tagged=clean.match(/^(?:KAI_RESULT:\s*)?(DOCUMENT|REVIEW|REVISION|CLARIFICATION|ANSWER)\s*[:\n]\s*([\s\S]+)$/i);
  if(tagged){
   const kind=tagged[1].toLowerCase() as Result["kind"],reply=tagged[2].trim();
   if(allowed(action,mode).includes(kind)&&reply.length<=16000&&(["answer","clarification"].includes(kind)||substantiveDraft(reply,mode)))return {kind,reply};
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
export class KaiProviderError extends Error{constructor(public stage:string){super(stage)}}
export async function requestKaiCompletion(payload:Payload,key:string,action:Action,mode:Mode){
 const start=Date.now();
 for(let attempt=0;attempt<2;attempt++){
  const remaining=115000-(Date.now()-start);
  if(remaining<1000)throw new KaiProviderError("provider_timeout");
  const {response_format,...plain}=payload;
  const request=attempt===0?payload:{...plain,messages:[...payload.messages,{role:"system",content:"FORMAT RECOVERY: Ignore all earlier JSON/output-format instructions. Return plain text starting with exactly one line KAI_RESULT: "+(action==="discuss"?"ANSWER or CLARIFICATION":action==="revise"?"REVISION or CLARIFICATION":mode==="review"?"REVIEW or CLARIFICATION":"DOCUMENT or CLARIFICATION")+". On subsequent lines provide the complete substantive document/review/revision, or one focused clarification question. Never claim sending or signing. Do not include JSON, code fences, or extra commentary."}]};
  const response=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},signal:AbortSignal.timeout(Math.min(attempt===0?65000:55000,remaining)),body:JSON.stringify(request)});
  if(!response.ok){console.warn("[Kai draft] Provider HTTP",response.status);throw new KaiProviderError("provider_http")}
  const data=await response.json(),choice=data.choices?.[0];
  if(choice?.finish_reason==="length")throw new KaiProviderError("generation_limit");
  if(choice?.finish_reason==="content_filter"||choice?.message?.refusal)throw new KaiProviderError("provider_refusal");
  try{return decode(choice?.message?.content,action,mode,choice?.finish_reason==="stop")}catch(error){
   console.warn("[Kai draft] Response format rejected",JSON.stringify({attempt:attempt+1,action,finish:choice?.finish_reason??"missing",contentType:typeof choice?.message?.content,length:typeof choice?.message?.content==="string"?choice.message.content.length:0,error:error instanceof Error?error.name:"UnknownError"}));
   if(attempt===1)throw new KaiProviderError("response_validation");
  }
 }
 throw new KaiProviderError("response_validation");
}
