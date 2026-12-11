import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { protectedProcedure,router } from "./_core/trpc";
import { KAI_VOICE_MAX_BYTES } from "../shared/kaiVoice";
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
export const kaiVoiceRouter=router({
 transcribe:protectedProcedure.input(voiceRecordingInput).mutation(async({ctx,input})=>{
  if(!process.env.OPENAI_API_KEY)throw new TRPCError({code:"PRECONDITION_FAILED",message:"Voice transcription is not configured."});
  if(!(await kaiAllowance(ctx.user)).limit)throw new TRPCError({code:"FORBIDDEN",message:"Kai access is required."});
  claim(ctx.user.id);
  try{return await transcribeKaiRecording(input,process.env.OPENAI_API_KEY)}catch(e){if(e instanceof TRPCError)throw e;throw new TRPCError({code:"BAD_GATEWAY",message:"Voice transcription failed. Try again or type your request."})}
 }),
});
