export type VoiceMode="draft"|"review"|"help";
export type VoiceAction="discuss"|"generate"|"revise"|"prepare"|"new-task";
export const KAI_ACKNOWLEDGMENTS=["Mm-hmm.","Got it.","Okay."] as const;
export const KAI_ACKNOWLEDGMENT_DELAY_MS=750;
export function shouldPlayVoiceAcknowledgment(state:{processing:boolean;capture:string;spoken:boolean;visible:boolean;hasClip:boolean}){
 return state.processing&&state.capture==="idle"&&state.spoken&&state.visible&&state.hasClip;
}
export const KAI_VOICE_MAX_SECONDS=60;
export const KAI_VOICE_SILENCE_MS=5000;
export const KAI_VOICE_IDLE_MS=25000;
export const KAI_VOICE_SESSION_MS=20*60*1000;
export const KAI_VOICE_SESSION_TURNS=24;
export const KAI_VOICE_MAX_FRAGMENTS=8;
export const KAI_VOICE_MAX_EMPTY_WINDOWS=2; // Used for backoff, not for ending an active session.
/** Keep a fragment through a transient empty recognition, without submitting it. */
export function recoverEmptyVoiceTurn(active:boolean,emptyWindows:number,elapsedMs:number){
 return active&&elapsedMs<KAI_VOICE_SESSION_MS;
}
export function emptyVoiceError(error:unknown){
 const message=error instanceof Error?error.message:typeof error==="object"&&error!==null&&"message" in error?String(error.message):"";
 return /no speech (?:was )?detected|no-speech|recording is empty/i.test(message);
}
export function mergeVoiceFragment(first:string,second:string){
 const a=first.trim(),b=second.trim();
 if(!a)return b.slice(0,12000);
 if(!b)return a.slice(0,12000);
 const prefix=a.replace(/[.!?,;:…]+$/,"").trim();
 if(b.toLowerCase()===prefix.toLowerCase()||b.toLowerCase().startsWith(prefix.toLowerCase()+" "))return b.slice(0,12000);
 return [(incompleteVoiceTurn(a)?prefix:a),b].join(" ").slice(0,12000);
}
// Low-level speech energy is common on mobile microphones. Track the local
// noise floor rather than using a single fixed threshold for all devices.
export function voiceActivity(){
 let noise=.002,heard=false,streak=0,lastSpeech=0,peak=0;
 return {sample(rms:number,now:number,frameMs:number){
  peak=Math.max(peak,rms);
  const threshold=Math.max(.003,noise*2.4);
  if(rms>threshold){streak+=Math.min(100,Math.max(0,frameMs));if(streak>=65){heard=true;lastSpeech=now}}
  else {streak=0;if(!heard)noise=Math.max(.0004,noise*.94+rms*.06)}
  return {heard,lastSpeech,peak};
 }};
}

/** Avoid committing an obviously unfinished dictation to a billable drafting action. */
export function incompleteVoiceTurn(text:string){
 const normalized=text.trim().toLowerCase().replace(/[.,!?;:…]+$/,"").trim();
 return /\b(?:between|and|or|with|for|from|to|of|the|a|an|my|our|their|that|which|because|basically|including|but|so|called|named|is|are|will|would|should|um|uh)$/.test(normalized);
}
export function endVoiceConversation(text:string){
 return /^(?:kai[, ]+)?(?:please )?(?:end (?:the |this )?conversation|stop listening|stop voice mode|goodbye)[.!?]*$/i.test(text.trim());
}
export const KAI_VOICE_MAX_BYTES=2_000_000;
export const KAI_VOICE_COOLDOWN_SECONDS=2;
export const KAI_VOICE_COOLDOWN_MESSAGE="Kai is briefly cooling down. Your voice request can retry shortly.";
/** Only an explicit pre-reservation cooldown may retry automatically. */
export function shouldRetryVoiceCooldown(error:{message?:string;code?:string}|null|undefined){
 return error?.code==="TOO_MANY_REQUESTS"&&error.message===KAI_VOICE_COOLDOWN_MESSAGE;
}
export function voiceRetryIntent(text:string){
 return /^(?:please\s+)?(?:try again|retry(?: that| it| the request)?|(?:can you (?:just )?)?(?:please )?(?:complete|finish|generate) (?:the|my|this|that) (?:agreement|draft|request|contract)|why (?:can.?t|couldn.?t|won.?t) you (?:complete|finish|do) (?:that request|that|it|the request))[.!?]*$/i.test(text.trim());
}
export function mergeVoiceRequest(unsent:string,text:string){
 const prior=unsent.trim(),next=text.trim();
 if(prior&&(voiceRetryIntent(next)||prior===next))return prior.slice(0,12000);
 return mergeVoiceFragment(prior,next);
}
/** Explicit request to prepare a signature workflow, not authority to send. */
export function voiceSigningIntent(text:string){
 const document="(?:it|(?:the|this|my|our) (?:draft|agreement|contract|document))";
 return new RegExp("\\b(?:prepare(?:\\s+"+document+")?\\s+for\\s+sign(?:ing|atures?)?|(?:make|get)\\s+"+document+"\\s+ready\\s+for\\s+sign(?:ing|atures?)?|request\\s+signatures?|send\\s+"+document+"(?:\\s+out)?(?:\\s+for\\s+sign(?:ing|atures?))?|email\\s+"+document+"|sign\\s+"+document+")\\b","i").test(text);
}
export function kaiLocalDate(date=new Date()){
 return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
}
export type KaiContextMessage={role:"user"|"assistant";content:string};
/** Prioritize user facts over lengthy assistant text, retaining early and recent turns. */
export function buildKaiConversationContext(messages:KaiContextMessage[],latest:string):KaiContextMessage[]{
 const current={role:"user" as const,content:latest.slice(0,12000)};
 const older=messages.map(m=>({role:m.role,content:m.content.slice(0,m.role==="assistant"?4000:12000)}));
 let total=current.content.length;
 const selected=new Set<number>();
 const take=(index:number)=>{const size=older[index].content.length;if(selected.has(index)||!size||selected.size>=31||total+size>48000)return;selected.add(index);total+=size};
 // Preserve the first user request, then the factual user turns and recent questions.
 const first=older.findIndex(m=>m.role==="user");if(first>=0)take(first);
 for(let i=older.length-1;i>=0;i--)if(older[i].role==="user")take(i);
 for(let i=older.length-1;i>=0;i--)if(older[i].role==="assistant")take(i);
 return [...Array.from(selected).sort((a,b)=>a-b).map(i=>older[i]),current];
}
/** Speech selects drafting intent, never document delivery or signature placement. */
export function voiceAction(text:string,mode:VoiceMode,completed:boolean,pendingDraft:boolean,pendingRevision=false):VoiceAction {
 const normalized=text.trim().toLowerCase().replace(/[.!?]+$/,"");
 if(mode==="draft"&&voiceSigningIntent(normalized))return completed?"prepare":"generate";
 if(completed&&mode==="draft"&&!pendingRevision&&/^(yes|sure|okay|ok|please do|go ahead)([ ,.!]+please)?$/.test(normalized))return "prepare";
 if(completed&&/\b(?:create|draft|write|generate|make|start)\s+(?:me\s+)?(?:another|a new|new|a different|different)\b/.test(normalized))return "new-task";
 if(completed&&(/\b(revise|change|modify|update|edit|replace|add|remove|correct|complete|finish)\b/.test(normalized)||/^(?:(?:the )?(?:agreement|nda|contract|party|recipient|company|purpose|term|duration|date|name) (?:is|will be|should be|was)|(?:make it|it is|it will be|it should be|between|one-way|mutual)\b)/.test(normalized)))return "revise";
 if(completed&&pendingRevision&&!/^(?:what|why|how|who|where|when|can you explain|tell me about)\b/.test(normalized))return "revise";
 if(completed&&/\b(create|draft|write|generate)\b/.test(normalized)&&!/^\s*(?:what|why|how|can you explain)\b/.test(normalized))return "new-task";
 if(mode==="help")return "discuss";
 if(!completed&&(pendingDraft||/\b(create|draft|write|generate|prepare|make|complete|finish|give me)\b/.test(normalized)||(mode==="review"&&/\b(review|analyze|summarize)\b/.test(normalized))))return "generate";
 return "discuss";
}
export function voiceAnnouncement(reply:string,completed:boolean,mode:VoiceMode,action:VoiceAction,kind?:string){
 if(kind==="clarification"||kind==="answer")return reply.replace(/[\x60#*_]/g,"").replace(/\s+/g," ").slice(0,1500);
 if(action==="prepare")return "Your draft is ready for the next step. When you're safely parked, open Document Studio, review the agreement, and verify the recipient email addresses and signature fields. Nothing has been sent.";
 if(action==="new-task")return "Start a new task when you're ready to create another document. Your current draft remains saved.";
 if(completed&&action==="revise")return "Got it, I’ve updated your saved draft. You can tell me any other changes, or ask me to help prepare it for signatures.";
 if(completed&&action==="generate")return mode==="review"?"Your contract review is ready. You can read it on screen when it's safe.":"Got it. Your agreement draft is ready. I've saved it in your Kai workspace. Would you like to prepare it for signatures? Review the agreement and recipient details before sending.";
 return reply.replace(/[\x60#*_]/g,"").replace(/\s+/g," ").slice(0,1500);
}


// Only finalized provider transcripts can reach the document workflow.
export type LiveVoiceEvent={type:string;item_id?:string;transcript?:string;delta?:string};
export function readLiveVoiceEvent(data:unknown):LiveVoiceEvent|null{
 if(typeof data!=="string"||data.length>64000)return null;
 try{
  const x=JSON.parse(data);
  if(typeof x.type!=="string")return null;
  return {type:x.type,item_id:typeof x.item_id==="string"?x.item_id.slice(0,128):undefined,transcript:typeof x.transcript==="string"?x.transcript.slice(0,12000):undefined,delta:typeof x.delta==="string"?x.delta.slice(0,12000):undefined};
 }catch{return null}
}
export function acceptLiveTranscript(event:LiveVoiceEvent,expected:string|undefined,accepting:boolean,seen:Set<string>){
 return accepting&&event.type==="conversation.item.input_audio_transcription.completed"&&!!event.item_id&&!seen.has(event.item_id)&&(!expected||event.item_id===expected);
}
