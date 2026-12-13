import {createHash,randomUUID} from "node:crypto";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { workspaceProcedure as protectedProcedure,router } from "./_core/trpc";
import { KAI_VOICE_MAX_BYTES,KAI_ACKNOWLEDGMENTS,KAI_VOICE_SESSION_MS } from "../shared/kaiVoice";
import { kaiAllowance } from "./kai";
const extensions:Record<string,string>={"audio/webm":"webm","audio/mp4":"mp4","audio/ogg":"ogg","audio/wav":"wav","audio/mpeg":"mp3","audio/x-m4a":"m4a","video/webm":"webm","video/mp4":"mp4"};
export const voiceRecordingInput=z.object({
 audio:z.string().min(64).max(Math.ceil(KAI_VOICE_MAX_BYTES/3)*4).regex(/^[A-Za-z0-9+/]+={0,2}$/),
 mime:z.string().max(100).refine(v=>Object.hasOwn(extensions,v.split(";")[0].trim().toLowerCase()),"Unsupported audio recording format")
});
const limits=new Map<number,{start:number;count:number;last:number}>();
function claim(userId:number){
 const now=Date.now();
 if(limits.size>=10000)limits.forEach((v,k)=>{if(now-v.start>=86400000)limits.delete(k)});
 const old=limits.get(userId);
 if(old&&now-old.last<3000)throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Wait a moment before recording again."});
 const current=old&&now-old.start<86400000?old:{start:now,count:0,last:0};
 if(current.count>=60||(!old&&limits.size>=10000))throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Voice transcription limit reached. You can still type to Kai."});
 current.count++;current.last=now;limits.set(userId,current);
}
export async function transcribeKaiRecording(input:z.infer<typeof voiceRecordingInput>,key:string){
 const mime=input.mime.split(";")[0].trim().toLowerCase(),bytes=Buffer.from(input.audio,"base64");
 if(bytes.length<48||bytes.length>KAI_VOICE_MAX_BYTES||bytes.toString("base64")!==input.audio||!extensions[mime])throw new TRPCError({code:"BAD_REQUEST",message:"Invalid audio recording."});
 const form=new FormData();
 form.append("file",new Blob([new Uint8Array(bytes)],{type:mime}),"kai-voice."+extensions[mime]);
 form.append("model",process.env.KAI_TRANSCRIPTION_MODEL||"gpt-transcribe");
 const response=await fetch("https://api.openai.com/v1/audio/transcriptions",{method:"POST",headers:{Authorization:"Bearer "+key},body:form,signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw new TRPCError({code:"BAD_GATEWAY",message:"Voice transcription is temporarily unavailable. Try again or type your request."});
 const result=await response.json();
 const text=typeof result.text==="string"?result.text.trim().slice(0,12000):"";
 if(!text)throw new TRPCError({code:"BAD_REQUEST",message:"No speech was detected. Try again."});
 return {text};
}

// Keep the speech provider separate from drafting and transcription. No API keys
// or provider voice IDs are exposed to the browser.
export const naturalSpeechInput=z.object({text:z.string().trim().min(1).max(1500)});
const speechLimits=new Map<number,{start:number;count:number;last:number}>();
let speechBudget={start:Date.now(),characters:0};
function claimSpeech(userId:number,characters:number){
 const now=Date.now();
 if(now-speechBudget.start>=86400000)speechBudget={start:now,characters:0};
 if(speechLimits.size>=10000)speechLimits.forEach((v,k)=>{if(now-v.start>=86400000)speechLimits.delete(k)});
 const old=speechLimits.get(userId);
 const current=old&&now-old.start<86400000?old:{start:now,count:0,last:0};
 if(now-current.last<1500||current.count>=30||speechBudget.characters+characters>100000||(!old&&speechLimits.size>=10000))
  throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Natural voice limit reached. You can still read Kai's responses."});
 current.count++;current.last=now;speechLimits.set(userId,current);speechBudget.characters+=characters;
}
export async function synthesizeKaiSpeech(text:string,key:string,voiceId:string){
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(voiceId))throw new TRPCError({code:"PRECONDITION_FAILED",message:"Natural voice configuration is invalid."});
 const response=await fetch("https://api.elevenlabs.io/v1/text-to-speech/"+encodeURIComponent(voiceId)+"?output_format=mp3_44100_128",{
  method:"POST",headers:{"xi-api-key":key,"Content-Type":"application/json",Accept:"audio/mpeg"},
  body:JSON.stringify({text:naturalSpeechInput.parse({text}).text,model_id:process.env.KAI_ELEVENLABS_MODEL||"eleven_flash_v2_5",voice_settings:{stability:0.45,similarity_boost:0.75,style:0,use_speaker_boost:true,speed:1.0}}),
  signal:AbortSignal.timeout(25000)
 });
 if(!response.ok){
  // Provider errors can contain account or request details. Never log the raw body.
  const body=await response.json().catch(()=>null) as {detail?:{status?:unknown}}|null;
  const kind=typeof body?.detail?.status==="string"?body.detail.status:"";
  const known=["missing_permissions","invalid_api_key","quota_exceeded","voice_not_found","model_not_found","subscription_required","detected_unusual_activity","rate_limit_exceeded","payment_required"];
  console.warn("[Kai ElevenLabs] Speech request rejected",response.status,known.includes(kind)?kind:"other");
  const message=kind==="missing_permissions"?"ElevenLabs API key needs Text-to-Speech permission.":kind==="invalid_api_key"?"ElevenLabs rejected the API key. Check the Railway secret.":kind==="quota_exceeded"||kind==="payment_required"?"ElevenLabs account has reached its usage or payment limit.":kind==="voice_not_found"?"The selected ElevenLabs voice is not available to this account.":kind==="model_not_found"?"The configured ElevenLabs speech model is unavailable.":kind==="subscription_required"?"ElevenLabs requires an eligible subscription for this voice.":kind==="detected_unusual_activity"?"ElevenLabs has restricted speech generation on this account.":response.status===401||response.status===403?"ElevenLabs rejected authentication or permissions. Check the API key and Text-to-Speech access.":response.status===429?"ElevenLabs usage or request limit reached. Try again later.":"ElevenLabs voice is temporarily unavailable. You can read Kai's reply.";
  throw new TRPCError({code:"BAD_GATEWAY",message});
 }
 if(!response.headers.get("content-type")?.toLowerCase().startsWith("audio/"))throw new TRPCError({code:"BAD_GATEWAY",message:"ElevenLabs returned an unexpected audio format."});
 const bytes=Buffer.from(await response.arrayBuffer());
 if(!bytes.length||bytes.length>2_000_000)throw new TRPCError({code:"BAD_GATEWAY",message:"Natural voice audio is unavailable."});
 return {audio:bytes.toString("base64"),mime:"audio/mpeg" as const};
}
// Only fixed, generic acknowledgments are cached: never user speech or document text.
type AckClip={text:string;audio:string;mime:"audio/mpeg"};
let ackCache:{configuration:string;promise:Promise<AckClip[]>;retryAfter:number}|null=null;
export function kaiAcknowledgmentClips(key:string,voiceId:string){
 const configuration=voiceId+":"+(process.env.KAI_ELEVENLABS_MODEL||"eleven_flash_v2_5");
 if(ackCache?.configuration===configuration&&Date.now()<ackCache.retryAfter)return ackCache.promise;
 const entry={configuration,promise:Promise.resolve([] as AckClip[]),retryAfter:Infinity};
 entry.promise=Promise.allSettled(KAI_ACKNOWLEDGMENTS.map(async text=>({text,...await synthesizeKaiSpeech(text,key,voiceId)}))).then(results=>{
  const clips=results.flatMap(r=>r.status==="fulfilled"?[r.value]:[]);
  if(clips.length!==KAI_ACKNOWLEDGMENTS.length)entry.retryAfter=Date.now()+300000;
  return clips;
 }).catch(()=>{entry.retryAfter=Date.now()+300000;return []});
 ackCache=entry;return entry.promise;
}

// The provider key and session configuration stay server-side. One leased
// connection per account, bounded daily connection count and duration.
export const liveOfferInput=z.object({sdp:z.string().min(20).max(64000).refine(v=>v.startsWith("v=0")&&!/\r?\nm=video /i.test(v),"Invalid audio offer")});
type LiveLease={id:string;callId:string;timer:ReturnType<typeof setTimeout>};
const liveLeases=new Map<number,LiveLease>();
const liveClaims=new Map<number,{start:number;count:number;last:number}>();
const liveConnecting=new Set<number>();
async function hangupLiveCall(callId:string,key:string){
 try{await fetch("https://api.openai.com/v1/realtime/calls/"+encodeURIComponent(callId)+"/hangup",{method:"POST",headers:{Authorization:"Bearer "+key},signal:AbortSignal.timeout(8000)})}catch{/* Client also closes its peer connection. */}
}
async function closeLiveLease(userId:number,id:string,key:string){
 const lease=liveLeases.get(userId);
 if(!lease||lease.id!==id)return;
 liveLeases.delete(userId);clearTimeout(lease.timer);await hangupLiveCall(lease.callId,key);
}
export function liveTranscriptionConfig(){
 return {type:"transcription",audio:{input:{transcription:{model:"gpt-transcribe",language:"en"},noise_reduction:{type:"near_field"},turn_detection:{type:"server_vad",threshold:0.4,prefix_padding_ms:500,silence_duration_ms:2200}}}};
}
export async function createLiveAudioCall(sdp:string,key:string,userId:number){
 const form=new FormData();form.set("sdp",sdp);form.set("session",JSON.stringify(liveTranscriptionConfig()));
 const reply=await fetch("https://api.openai.com/v1/realtime/calls",{method:"POST",headers:{Authorization:"Bearer "+key,"OpenAI-Safety-Identifier":createHash("sha256").update("flowdocs:"+userId).digest("hex"),Accept:"application/sdp"},body:form,signal:AbortSignal.timeout(20000)});
 if(!reply.ok){console.warn("[Kai live voice] Connection refused",reply.status);throw new TRPCError({code:"BAD_GATEWAY",message:"Live voice is temporarily unavailable."})}
 const location=reply.headers.get("location")||"",callId=location.split("/").filter(Boolean).at(-1)||"";
 const answer=await reply.text();
 if(!/^[A-Za-z0-9_-]{8,128}$/.test(callId)||!answer.startsWith("v=0")||answer.length>64000){if(/^[A-Za-z0-9_-]{8,128}$/.test(callId))await hangupLiveCall(callId,key);throw new TRPCError({code:"BAD_GATEWAY",message:"Live voice connection was incomplete."})}
 return {answer,callId};
}
function claimLive(userId:number){
 const now=Date.now();
 if(liveClaims.size>=10000)liveClaims.forEach((v,k)=>{if(now-v.start>=86400000)liveClaims.delete(k)});
 const old=liveClaims.get(userId),current=old&&now-old.start<86400000?old:{start:now,count:0,last:0};
 if(liveConnecting.has(userId)||current.count>=5||now-current.last<10000||(liveLeases.size+liveConnecting.size>=100&&!liveLeases.has(userId))||(!old&&liveClaims.size>=10000))
  throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Live voice connection limit reached. Recording mode remains available."});
 current.count++;current.last=now;liveClaims.set(userId,current);liveConnecting.add(userId);
}
export const kaiVoiceRouter=router({
 startLive:protectedProcedure.input(liveOfferInput).mutation(async({ctx,input})=>{
  const key=process.env.OPENAI_API_KEY;
  if(!key||!(await kaiAllowance(ctx.user)).limit)throw new TRPCError({code:"FORBIDDEN",message:"Live voice access is unavailable."});
  const userId=ctx.user.id;claimLive(userId);
  try{
   const previous=liveLeases.get(userId);if(previous)await closeLiveLease(userId,previous.id,key);
   const {answer,callId}=await createLiveAudioCall(input.sdp,key,userId);
   const id=randomUUID();
   const timer=setTimeout(()=>{void closeLiveLease(userId,id,key)},KAI_VOICE_SESSION_MS+30000);timer.unref();
   liveLeases.set(userId,{id,callId,timer});return {answer,sessionId:id};
  }finally{liveConnecting.delete(userId)}
 }),
 stopLive:protectedProcedure.input(z.object({sessionId:z.string().uuid()})).mutation(async({ctx,input})=>{
  if(process.env.OPENAI_API_KEY)await closeLiveLease(ctx.user.id,input.sessionId,process.env.OPENAI_API_KEY);
  return {closed:true};
 }),

 acknowledgments:protectedProcedure.mutation(async({ctx})=>{
  const key=process.env.ELEVENLABS_API_KEY;
  if(!key||!(await kaiAllowance(ctx.user)).limit)return [];
  return kaiAcknowledgmentClips(key,process.env.KAI_ELEVENLABS_VOICE_ID||"JBFqnCBsd6RMkjVDRZzb");
 }),
 naturalStatus:protectedProcedure.query(()=>({available:!!process.env.ELEVENLABS_API_KEY})),
 speak:protectedProcedure.input(naturalSpeechInput).mutation(async({ctx,input})=>{
  const key=process.env.ELEVENLABS_API_KEY;
  if(!key)throw new TRPCError({code:"PRECONDITION_FAILED",message:"ElevenLabs voice is not configured yet."});
  if(!(await kaiAllowance(ctx.user)).limit)throw new TRPCError({code:"FORBIDDEN",message:"Kai access is required."});
  claimSpeech(ctx.user.id,input.text.length);
  try{return await synthesizeKaiSpeech(input.text,key,process.env.KAI_ELEVENLABS_VOICE_ID||"JBFqnCBsd6RMkjVDRZzb")}
  catch(e){if(e instanceof TRPCError)throw e;throw new TRPCError({code:"BAD_GATEWAY",message:"Natural voice playback is temporarily unavailable."})}
 }),

 transcribe:protectedProcedure.input(voiceRecordingInput).mutation(async({ctx,input})=>{
  if(!process.env.OPENAI_API_KEY)throw new TRPCError({code:"PRECONDITION_FAILED",message:"Voice transcription is not configured."});
  if(!(await kaiAllowance(ctx.user)).limit)throw new TRPCError({code:"FORBIDDEN",message:"Kai access is required."});
  claim(ctx.user.id);
  try{return await transcribeKaiRecording(input,process.env.OPENAI_API_KEY)}catch(e){if(e instanceof TRPCError)throw e;throw new TRPCError({code:"BAD_GATEWAY",message:"Voice transcription failed. Try again or type your request."})}
 }),
});
