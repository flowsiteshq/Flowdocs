import {readFileSync} from "node:fs";
import { afterEach,describe,expect,it,vi } from "vitest";
import { buildKaiConversationContext,kaiLocalDate,voiceSigningIntent,voiceAction,voiceAnnouncement,mergeVoiceRequest,shouldRetryVoiceCooldown,KAI_VOICE_COOLDOWN_MESSAGE,incompleteVoiceTurn,endVoiceConversation,KAI_VOICE_SILENCE_MS,KAI_VOICE_SESSION_TURNS,KAI_VOICE_SESSION_MS,recoverEmptyVoiceTurn,emptyVoiceError,mergeVoiceFragment,voiceActivity,KAI_VOICE_MAX_EMPTY_WINDOWS,KAI_ACKNOWLEDGMENTS,shouldPlayVoiceAcknowledgment,readLiveVoiceEvent,acceptLiveTranscript } from "../shared/kaiVoice";
import { transcribeKaiRecording,voiceRecordingInput,kaiVoiceRouter,naturalSpeechInput,synthesizeKaiSpeech,kaiAcknowledgmentClips,createLiveAudioCall,liveOfferInput,liveTranscriptionConfig } from "./kaiVoice";
import type {TrpcContext} from "./_core/context";
afterEach(()=>vi.unstubAllGlobals());
describe("Kai voice intent and safety",()=>{
 it("pauses the microphone after an unrecoverable request without dropping the saved input",()=>{
  const panel=readFileSync(new URL("../client/src/components/KaiVoicePanel.tsx",import.meta.url),"utf8");
  const page=readFileSync(new URL("../client/src/pages/KaiPage.tsx",import.meta.url),"utf8");
  expect(panel).toContain("if(!continueAfterReply){endSession()");
  expect(page).toContain("announce(message,false)");
 });
 it("finishes a long membership conversation when the user requests signing, without sending",()=>{
  const facts=["Create an agreement for Example Student.","Example Martial Arts is the provider.","The agreement covers martial arts training.","The student is an adult.","$149 per month for twelve months.","Recurring payments on the tenth."];
  const turns=facts.flatMap(content=>[{role:"user" as const,content},{role:"assistant" as const,content:"Understood. Can you clarify one detail?"}]);
  const latest="No, the first payment is due today. Okay, make the agreement ready for signature.";
  expect(voiceSigningIntent(latest)).toBe(true);
  expect(voiceAction(latest,"draft",false,true)).toBe("generate");
  expect(voiceAction("Send the agreement out for signing","draft",true,false)).toBe("prepare");
  const context=buildKaiConversationContext(turns,latest);
  expect(context.filter(m=>m.role==="user").map(m=>m.content)).toEqual([...facts,latest]);
  expect(context.length).toBe(13);
  expect(kaiLocalDate(new Date(2026,11,11,23,59))).toBe("2026-12-11");
 });

 it("uses persistent live transcription and submits only the final matching turn once",()=>{
  const delta=readLiveVoiceEvent(JSON.stringify({type:"conversation.item.input_audio_transcription.delta",item_id:"one",delta:"Create a"}))!;
  const final=readLiveVoiceEvent(JSON.stringify({type:"conversation.item.input_audio_transcription.completed",item_id:"one",transcript:"Create an NDA between Example A and Example B"}))!;
  const seen=new Set<string>();
  expect(acceptLiveTranscript(delta,"one",true,seen)).toBe(false);
  expect(acceptLiveTranscript(final,"two",true,seen)).toBe(false);
  expect(acceptLiveTranscript(final,"one",false,seen)).toBe(false);
  expect(acceptLiveTranscript(final,"one",true,seen)).toBe(true);
  seen.add("one");expect(acceptLiveTranscript(final,"one",true,seen)).toBe(false);
  expect(readLiveVoiceEvent("bad json")).toBeNull();
 });
 it("negotiates audio-only WebRTC on the server without exposing the API key",async()=>{
  const sdp="v=0\r\no=- 123 456 IN IP4 127.0.0.1\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111";
  const fn=vi.fn().mockResolvedValue(new Response(sdp,{headers:{location:"/v1/realtime/calls/rtc_mock123"}}));vi.stubGlobal("fetch",fn);
  expect(liveOfferInput.safeParse(sdp).success).toBe(false);
  expect(liveOfferInput.safeParse({sdp}).success).toBe(true);
  expect(liveOfferInput.safeParse({sdp:sdp+"\r\nm=video 9 RTP/AVP 1"}).success).toBe(false);
  expect(await createLiveAudioCall(sdp,"fake-key",42)).toEqual({answer:sdp,callId:"rtc_mock123"});
  expect(fn.mock.calls[0][0]).toBe("https://api.openai.com/v1/realtime/calls");
  expect(JSON.parse(fn.mock.calls[0][1].body.get("session"))).toEqual(liveTranscriptionConfig());
  expect(liveTranscriptionConfig().type).toBe("transcription");
  expect(fn.mock.calls[0][1].headers["OpenAI-Safety-Identifier"]).not.toBe("42");
 });
 it("handles the requested spoken NDA command as generation",()=>{
  expect(voiceAction("Create a contract between Joe Blow and Jane Doe. I want it to be an NDA for Xmen Staffing.","draft",false,false)).toBe("generate");
 });
 it("waits for an unfinished sentence instead of generating a placeholder NDA",()=>{
  expect(incompleteVoiceTurn("I'd like to create an NDA between.")).toBe(true);
  expect(incompleteVoiceTurn("The NDA is basically")).toBe(true);
  expect(incompleteVoiceTurn("It will be for")).toBe(true);
  expect(incompleteVoiceTurn("I'd like to create an NDA between Example A and Example B")).toBe(false);
  expect(incompleteVoiceTurn("Make it mutual")).toBe(false);
  expect(KAI_VOICE_SILENCE_MS).toBeGreaterThanOrEqual(4000);
 });
 it("acknowledges a captured turn only while processing, never while listening",()=>{
  const processing={processing:true,capture:"idle",spoken:true,visible:true,hasClip:true};
  expect(shouldPlayVoiceAcknowledgment(processing)).toBe(true);
  expect(shouldPlayVoiceAcknowledgment({...processing,capture:"recording"})).toBe(false);
  expect(shouldPlayVoiceAcknowledgment({...processing,processing:false})).toBe(false);
  expect(shouldPlayVoiceAcknowledgment({...processing,visible:false})).toBe(false);
  expect(shouldPlayVoiceAcknowledgment({...processing,spoken:false})).toBe(false);
  expect(shouldPlayVoiceAcknowledgment({...processing,hasClip:false})).toBe(false);
  expect(KAI_ACKNOWLEDGMENTS).toContain("Mm-hmm.");
 });
 it("reuses only fixed acknowledgment clips across requests",async()=>{
  const fn=vi.fn().mockImplementation(async()=>new Response(Uint8Array.from([1,2,3]),{headers:{"content-type":"audio/mpeg"}}));
  vi.stubGlobal("fetch",fn);
  const first=await kaiAcknowledgmentClips("fake-key","ack-test-voice");
  const second=await kaiAcknowledgmentClips("fake-key","ack-test-voice");
  expect(first).toEqual(second);expect(fn).toHaveBeenCalledTimes(KAI_ACKNOWLEDGMENTS.length);
  expect(fn.mock.calls.map(c=>JSON.parse(c[1].body).text)).toEqual([...KAI_ACKNOWLEDGMENTS]);
 });
 it("recovers from the reported Between → no speech problem without losing the fragment",()=>{
  const fragment="Between.";
  expect(emptyVoiceError(new Error("No speech was detected. Try again."))).toBe(true);
  expect(emptyVoiceError(new Error("API key not configured"))).toBe(false);
  expect(recoverEmptyVoiceTurn(true,0,3000)).toBe(true);
  expect(recoverEmptyVoiceTurn(true,1,28000)).toBe(true);
  expect(recoverEmptyVoiceTurn(true,KAI_VOICE_MAX_EMPTY_WINDOWS,56000)).toBe(true);
  expect(recoverEmptyVoiceTurn(true,20,300000)).toBe(true);
  expect(recoverEmptyVoiceTurn(false,0,0)).toBe(false);
  expect(recoverEmptyVoiceTurn(true,0,KAI_VOICE_SESSION_MS)).toBe(false);
  expect(mergeVoiceFragment(fragment,"")).toBe(fragment);
  expect(mergeVoiceFragment(fragment,"Example A and Example B")).toBe("Between Example A and Example B");
  expect(mergeVoiceFragment(fragment,"Between Example A and Example B")).toBe("Between Example A and Example B");
  expect(mergeVoiceRequest(fragment,"Example A and Example B")).toBe("Between Example A and Example B");
 });
 it("detects quiet speech that the prior fixed threshold discarded and ignores short spikes",()=>{
  const activity=voiceActivity();
  for(let i=0;i<12;i++)expect(activity.sample(.001,i*20,20).heard).toBe(false);
  expect(activity.sample(.03,240,20).heard).toBe(false);
  expect(activity.sample(.001,260,20).heard).toBe(false);
  for(let i=0;i<3;i++)expect(activity.sample(.006,280+i*20,20).heard).toBe(false);
  const voiced=activity.sample(.006,340,20);
  expect(voiced.heard).toBe(true);expect(voiced.lastSpeech).toBe(340);
  expect(activity.sample(.001,2000,20).lastSpeech).toBe(340);
 });
 it("retains a warm mic only during the explicitly started session",()=>{
  const panel=readFileSync(new URL("../client/src/components/KaiVoicePanel.tsx",import.meta.url),"utf8");
  expect(panel).toContain("clean(activeSession.current)");
  expect(panel).toContain("t.enabled=false");
  expect(panel).toContain("t.enabled=true");
  expect(panel).toContain("activeSession.current=false;releaseMic()");
  expect(panel).toContain('if(emptyVoiceError(e)){deliver("",run);return}');
  expect(panel).toContain("getFloatTimeDomainData");
 });
 it("starts continuous conversation on explicit user initiation and prevents unintended sending",()=>{
  expect(KAI_VOICE_SESSION_TURNS).toBe(24);
  expect(KAI_VOICE_SESSION_MS).toBe(1200000);
  expect(endVoiceConversation("Kai, stop listening.")).toBe(true);
  expect(endVoiceConversation("The NDA should stop disclosure")).toBe(false);
  expect(endVoiceConversation("That's all")).toBe(false);
  const panel=readFileSync(new URL("../client/src/components/KaiVoicePanel.tsx",import.meta.url),"utf8");
  expect(panel).toContain("[handsFree,setHandsFree]=useState(true)");
  expect(panel).toContain("useState(recording||!native)");
  expect(panel).toContain("rec.continuous=true");
  expect(panel).toContain("forcedContinuation||incompleteVoiceTurn(text)");
  expect(panel).toContain("callback.current(partial,false)");
  expect(voiceAction("Agreement will be for Example Company","draft",true,false)).toBe("revise");
 });
 it("continues a draft after a clarification and supports revisions",()=>{
  expect(voiceAction("Mutual confidentiality for a year","draft",false,true)).toBe("generate");
  expect(voiceAction("Change the date","draft",true,false)).toBe("revise");
  expect(voiceAction("Create another agreement","draft",true,false)).toBe("new-task");
 });
 it("retains the exact failed clarification when the user asks to retry",()=>{
  const details="It is a one-way NDA for Example Company. The recipient will not disclose confidential information.";
  expect(mergeVoiceRequest(details,"Can you just please complete the agreement")).toBe(details);
  expect(mergeVoiceRequest(details,"Why can't you complete that request")).toBe(details);
  expect(mergeVoiceRequest(details,details)).toBe(details);
  expect(mergeVoiceRequest(details,"Use a two-year term")).toBe(details+" Use a two-year term");
  expect(voiceAction("Please complete the agreement","draft",false,false)).toBe("generate");
  expect(voiceAction(details,"draft",false,true)).toBe("generate");
 });
 it("only automatically retries a confirmed cooldown, never an ambiguous provider failure or active lock",()=>{
  expect(shouldRetryVoiceCooldown({code:"TOO_MANY_REQUESTS",message:KAI_VOICE_COOLDOWN_MESSAGE})).toBe(true);
  expect(shouldRetryVoiceCooldown({code:"CONFLICT",message:KAI_VOICE_COOLDOWN_MESSAGE})).toBe(false);
  expect(shouldRetryVoiceCooldown({code:"TOO_MANY_REQUESTS",message:"Monthly fair-use limit reached"})).toBe(false);
  expect(shouldRetryVoiceCooldown({code:"INTERNAL_SERVER_ERROR",message:"Provider unavailable"})).toBe(false);
 });
 it("continues preparation and spoken revision without clicking any button",()=>{
  expect(voiceAction("Let's prepare for signatures.","draft",true,false)).toBe("prepare");
  expect(voiceAction("Prepare the agreement for signing","draft",true,false)).toBe("prepare");
  expect(voiceAction("Make it one-way","draft",true,false)).toBe("revise");
  expect(voiceAction("January first, 2027","draft",true,false,true)).toBe("revise");
  expect(voiceAction("Yes","draft",true,false,true)).toBe("revise");
  expect(voiceAction("Create another agreement","draft",true,false,true)).toBe("new-task");
  expect(voiceAnnouncement("What is the effective date?",true,"draft","revise","clarification")).toBe("What is the effective date?");
  const page=readFileSync(new URL("../client/src/pages/KaiPage.tsx",import.meta.url),"utf8");
  expect(page).toContain('signingTurn(mergeVoiceRequest(input,text))');
  expect(page).toContain("state.pendingVoiceDraft,state.pendingVoiceRevision");
  const panel=readFileSync(new URL("../client/src/components/KaiVoicePanel.tsx",import.meta.url),"utf8");
  expect(panel).not.toContain("if(!continueAfterReply)endSession()");
  expect(panel).toContain("!active&&!session?");
  expect(panel).toContain("if(!lastVoiceRequest.current)return");
 });
 it("never sends or signs an agreement in response to speech",()=>{
  expect(voiceAction("Yes, send it","draft",true,false)).toBe("prepare");
  expect(voiceAnnouncement("",true,"draft","prepare")).toContain("Nothing has been sent.");
  expect(voiceAnnouncement("draft text",true,"draft","generate")).toContain("Would you like to prepare it for signatures?");
 });
 it("limits the spoken reply and cleans markup",()=>{
  expect(voiceAnnouncement("## What is the date?",false,"draft","generate")).toBe(" What is the date?");
  expect(voiceAnnouncement("a".repeat(2000),false,"draft","discuss").length).toBe(1500);
 });
 it("rejects unsupported audio and unauthenticated transcription",async()=>{
  const audio=Buffer.alloc(100).toString("base64");
  expect(voiceRecordingInput.safeParse({audio,mime:"text/html"}).success).toBe(false);
  expect(voiceRecordingInput.safeParse({audio,mime:"audio/mp4"}).success).toBe(true);
  const caller=kaiVoiceRouter.createCaller({user:null,req:{} as TrpcContext["req"],res:{} as TrpcContext["res"]});
  await expect(caller.transcribe({audio,mime:"audio/webm"})).rejects.toMatchObject({code:"UNAUTHORIZED"});
 });
 it("submits bounded audio to the configured transcription provider and returns text",async()=>{
  const audio=Buffer.alloc(100).toString("base64");
  const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>({text:"Create an NDA."})});vi.stubGlobal("fetch",fetcher);
  expect(await transcribeKaiRecording({audio,mime:"audio/webm;codecs=opus"},"test-key")).toEqual({text:"Create an NDA."});
  const [url,init]=fetcher.mock.calls[0];
  expect(url).toBe("https://api.openai.com/v1/audio/transcriptions");
  expect(init.body.get("model")).toBe(process.env.KAI_TRANSCRIPTION_MODEL||"gpt-transcribe");
  expect(init.body.get("file").name).toBe("kai-voice.webm");
 });
 it("returns a safe error when the provider rejects the recording",async()=>{
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:false}));
  await expect(transcribeKaiRecording({audio:Buffer.alloc(100).toString("base64"),mime:"audio/mp4"},"test-key")).rejects.toMatchObject({code:"BAD_GATEWAY"});
 });
});

describe("ElevenLabs natural voice",()=>{
 it("uses the natural provider automatically and never silently falls back to browser synthesis",()=>{
  const panel=readFileSync(new URL("../client/src/components/KaiVoicePanel.tsx",import.meta.url),"utf8");
  expect(panel).toContain("const canPlay=naturalAvailable");
  expect(panel).toContain("Natural voice · ElevenLabs active");
  expect(panel).toContain("text replies only");
  expect(panel).not.toMatch(/speechSynthesis|SpeechSynthesisUtterance/);
 });
 it("requires authentication and bounds reply length",async()=>{
  expect(naturalSpeechInput.safeParse({text:"x".repeat(1501)}).success).toBe(false);
  expect(naturalSpeechInput.safeParse({text:"  "}).success).toBe(false);
  const caller=kaiVoiceRouter.createCaller({user:null,req:{} as TrpcContext["req"],res:{} as TrpcContext["res"]});
  await expect(caller.speak({text:"Hello"})).rejects.toMatchObject({code:"UNAUTHORIZED"});
  await expect(caller.naturalStatus()).rejects.toMatchObject({code:"UNAUTHORIZED"});
  await expect(caller.acknowledgments()).rejects.toMatchObject({code:"UNAUTHORIZED"});
  await expect(caller.startLive({sdp:"v=0\r\no=- 123 456 IN IP4 127.0.0.1"})).rejects.toMatchObject({code:"UNAUTHORIZED"});
 });
 it("routes bounded speech to ElevenLabs and returns MP3 without exposing the key",async()=>{
  const bytes=Uint8Array.from([1,2,3,4]);
  const fetcher=vi.fn().mockResolvedValue(new Response(bytes,{headers:{"content-type":"audio/mpeg"}}));
  vi.stubGlobal("fetch",fetcher);
  expect(await synthesizeKaiSpeech("Hello, I'm Kai.","test-key","voice_123")).toEqual({audio:"AQIDBA==",mime:"audio/mpeg"});
  const [url,init]=fetcher.mock.calls[0];
  expect(url).toBe("https://api.elevenlabs.io/v1/text-to-speech/voice_123?output_format=mp3_44100_128");
  expect(init.headers["xi-api-key"]).toBe("test-key");
  expect(JSON.parse(init.body)).toMatchObject({text:"Hello, I'm Kai.",model_id:process.env.KAI_ELEVENLABS_MODEL||"eleven_flash_v2_5"});
 });
 it("does not leak upstream errors or accept a non-audio response",async()=>{
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue(new Response("secret",{status:401})));
  await expect(synthesizeKaiSpeech("Hello","fake","voice_123")).rejects.toMatchObject({code:"BAD_GATEWAY",message:"ElevenLabs rejected authentication or permissions. Check the API key and Text-to-Speech access."});
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue(new Response(JSON.stringify({detail:{status:"missing_permissions",message:"sensitive provider detail"}}),{status:401})));
  await expect(synthesizeKaiSpeech("Hello","fake","voice_123")).rejects.toMatchObject({code:"BAD_GATEWAY",message:"ElevenLabs API key needs Text-to-Speech permission."});
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue(new Response("not audio",{status:200})));
  await expect(synthesizeKaiSpeech("Hello","fake","voice_123")).rejects.toMatchObject({code:"BAD_GATEWAY"});
 });
});
