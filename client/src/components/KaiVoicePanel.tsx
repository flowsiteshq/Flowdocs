import {useEffect,useRef,useState} from "react";
import { Mic, MicOff, Volume2, Square, AudioLines, CircleHelp } from "lucide-react";
import {trpc} from "@/lib/trpc";
import {KAI_VOICE_MAX_BYTES,KAI_VOICE_MAX_SECONDS} from "../../../shared/kaiVoice";
import "./kai-voice.css";
type SpeechEvent={resultIndex:number;results:ArrayLike<{isFinal:boolean;0:{transcript:string}}>};
type Recognition={lang:string;continuous:boolean;interimResults:boolean;onresult:((event:SpeechEvent)=>void)|null;onerror:((event:{error:string})=>void)|null;onend:(()=>void)|null;start():void;stop():void;abort():void};
type RecognitionConstructor=new()=>Recognition;
function recognitionConstructor(){const w=window as typeof window & {SpeechRecognition?:RecognitionConstructor;webkitSpeechRecognition?:RecognitionConstructor};return w.SpeechRecognition??w.webkitSpeechRecognition}
export function canSpeakKai(){return typeof window!=="undefined"&&"speechSynthesis" in window&&typeof SpeechSynthesisUtterance!=="undefined"}
export function speakKai(text:string,onEnd?:()=>void,onError?:()=>void){
 if(!canSpeakKai()||!text.trim())return false;
 try{window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang="en-US";utterance.rate=.98;utterance.onend=()=>onEnd?.();utterance.onerror=()=>onError?.();window.speechSynthesis.speak(utterance);return true}catch{return false}
}
type Capture="idle"|"starting"|"listening"|"recording"|"transcribing";
export function KaiVoicePanel({disabled,onTranscript,reply,replyId,continueAfterReply,speakResponses,onSpeakResponses}:{disabled:boolean;onTranscript:(text:string,autoSubmit:boolean)=>void;reply:string;replyId:number;continueAfterReply:boolean;speakResponses:boolean;onSpeakResponses:(value:boolean)=>void}){
 const [capture,setCapture]=useState<Capture>("idle"),[error,setError]=useState(""),[transcript,setTranscript]=useState(""),[auto,setAuto]=useState(true),[handsFree,setHandsFree]=useState(false),[session,setSession]=useState(false);
 const native=typeof window!=="undefined"&&!!recognitionConstructor(),recording=typeof MediaRecorder!=="undefined"&&typeof navigator!=="undefined"&&!!navigator.mediaDevices?.getUserMedia;
 const [recordInstead,setRecordInstead]=useState(!native);
 const recognition=useRef<Recognition|null>(null),recorder=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),timeout=useRef<number|undefined>(undefined),generation=useRef(0);
 const audioContext=useRef<AudioContext|null>(null),animation=useRef<number|undefined>(undefined);
 const callback=useRef(onTranscript);callback.current=onTranscript;
 const activeSession=useRef(false),sessionStarted=useRef(0),turns=useRef(0),lastCapture=useRef(0),followTimer=useRef<number|undefined>(undefined),sessionTimer=useRef<number|undefined>(undefined);
 const lastReplyId=useRef(replyId),live=useRef({disabled,capture,handsFree,auto,speakResponses});
 live.current={disabled,capture,handsFree,auto,speakResponses};
 const endSession=()=>{activeSession.current=false;if(followTimer.current!==undefined)window.clearTimeout(followTimer.current);followTimer.current=undefined;if(sessionTimer.current!==undefined)window.clearTimeout(sessionTimer.current);sessionTimer.current=undefined;setSession(false)};

 const transcribe=trpc.kaiVoice.transcribe.useMutation();
 const naturalStatus=trpc.kaiVoice.naturalStatus.useQuery(undefined,{retry:false});
 const naturalSpeak=trpc.kaiVoice.speak.useMutation();
 const [natural,setNatural]=useState(false),[playing,setPlaying]=useState(false);
 const naturalAvailable=naturalStatus.data?.available===true;
 const canPlay=natural?naturalAvailable:canSpeakKai();
 const playbackRun=useRef(0),player=useRef<HTMLAudioElement|null>(null),audioUrl=useRef<string|null>(null);
 const cachedSpeech=useRef<{text:string;audio:string}|null>(null);
 const stopSpeech=(update=true)=>{
  playbackRun.current++;
  if(canSpeakKai())window.speechSynthesis.cancel();
  if(player.current){player.current.onended=null;player.current.onerror=null;player.current.pause();player.current.removeAttribute("src");player.current=null}
  if(audioUrl.current){URL.revokeObjectURL(audioUrl.current);audioUrl.current=null}
  if(update)setPlaying(false);
 };
 const playReply=(text:string,onEnd?:()=>void)=>{
  stopSpeech();const run=playbackRun.current;
  const done=()=>{if(run===playbackRun.current){stopSpeech();onEnd?.()}};
  const fail=(message:string)=>{if(run===playbackRun.current){stopSpeech();endSession();setError(message)}};
  setPlaying(true);setError("");
  if(!natural){
   if(!speakKai(text,done,()=>fail("Spoken playback was blocked. Use Replay Kai or read the reply.")))fail("Spoken playback is unavailable.");
   return;
  }
  void (async()=>{
   try{
    if(!naturalAvailable)throw new Error("ElevenLabs voice is not configured yet.");
    const result=cachedSpeech.current?.text===text?cachedSpeech.current:await naturalSpeak.mutateAsync({text:text.trim().slice(0,1500)});
    if(run!==playbackRun.current||document.hidden)return;
    cachedSpeech.current={text,audio:result.audio};
    const audio=new Audio();player.current=audio;
    const binary=atob(result.audio),bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
    const url=URL.createObjectURL(new Blob([bytes],{type:"audio/mpeg"}));audioUrl.current=url;
    audio.src=url;audio.onended=done;audio.onerror=()=>fail("The natural voice audio could not be played.");
    await audio.play();
   }catch(e){fail(e instanceof Error?e.message:"Natural voice playback is unavailable. Read Kai's reply or try Replay Kai.")}
  })();
 };
 const clean=()=>{
  if(timeout.current!==undefined)window.clearTimeout(timeout.current);timeout.current=undefined;
  if(animation.current!==undefined)window.cancelAnimationFrame(animation.current);animation.current=undefined;
  if(audioContext.current){void audioContext.current.close().catch(()=>{});audioContext.current=null;}
  stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;
 };
 const cancel=(update=true)=>{
  generation.current++;activeSession.current=false;if(sessionTimer.current!==undefined)window.clearTimeout(sessionTimer.current);sessionTimer.current=undefined;if(followTimer.current!==undefined)window.clearTimeout(followTimer.current);followTimer.current=undefined;
  if(recognition.current){try{recognition.current.abort()}catch{}recognition.current=null;}
  if(recorder.current?.state==="recording"){try{recorder.current.stop()}catch{}}
  recorder.current=null;clean();if(update){setCapture("idle");setSession(false);}
 };
 useEffect(()=>{const hidden=()=>{if(document.hidden){cancel();stopSpeech()}};document.addEventListener("visibilitychange",hidden);return()=>{document.removeEventListener("visibilitychange",hidden);cancel(false);stopSpeech(false)}},[]);
 const deliver=(value:string,run:number)=>{if(run!==generation.current)return;const text=value.trim().slice(0,12000);setCapture("idle");if(!text){endSession();setError("No speech was detected. Try again or type your message.");return}setTranscript(text);lastCapture.current=Date.now();turns.current++;callback.current(text,auto)};
 const beginNative=(run:number)=>{
  const Ctor=recognitionConstructor();if(!Ctor){setError("Live recognition is unavailable. Try recording instead.");setCapture("idle");endSession();return}
  let final="",partial="",failed=false;
  const rec=new Ctor();recognition.current=rec;rec.lang="en-US";rec.continuous=false;rec.interimResults=true;
  rec.onresult=e=>{if(run!==generation.current)return;partial="";for(let i=e.resultIndex;i<e.results.length;i++){const result=e.results[i];if(result.isFinal)final+=" "+result[0].transcript;else partial+=" "+result[0].transcript}setTranscript((final+partial).trim())};
  rec.onerror=e=>{if(run!==generation.current)return;failed=true;endSession();setError(e.error==="not-allowed"?"Microphone permission was denied. Allow microphone access or type your request.":"Voice recognition didn't finish. Try recording instead or type your request.");setCapture("idle")};
  rec.onend=()=>{if(run!==generation.current)return;recognition.current=null;clean();if(!failed)deliver(final,run)};
  try{rec.start();setCapture("listening");timeout.current=window.setTimeout(()=>{try{rec.stop()}catch{}},KAI_VOICE_MAX_SECONDS*1000)}catch{setError("Unable to start voice recognition. Try recording instead.");setCapture("idle");recognition.current=null;endSession()}
 };
 const beginRecording=async(run:number)=>{
  if(!recording){setError("Microphone recording is unavailable on this device. Type to Kai instead.");setCapture("idle");endSession();return}
  try{
   const mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
   if(run!==generation.current){mic.getTracks().forEach(t=>t.stop());return}
   stream.current=mic;const type=["audio/webm;codecs=opus","audio/mp4","audio/webm","audio/ogg"].find(v=>MediaRecorder.isTypeSupported(v));
   const rec=new MediaRecorder(mic,type?{mimeType:type,audioBitsPerSecond:32000}:undefined);recorder.current=rec;const chunks:Blob[]=[];let bytes=0;
   rec.ondataavailable=e=>{if(e.data.size){bytes+=e.data.size;chunks.push(e.data)}if(bytes>KAI_VOICE_MAX_BYTES&&rec.state==="recording")rec.stop()};
   rec.onerror=()=>{if(run!==generation.current)return;cancel();setError("Could not record your voice. Try again.")};
   rec.onstop=async()=>{
    if(run!==generation.current)return;clean();recorder.current=null;
    const blob=new Blob(chunks,{type:rec.mimeType||type||"audio/webm"});
    if(blob.size>KAI_VOICE_MAX_BYTES||blob.size<48){setCapture("idle");endSession();setError("Recording is too long or empty. Try a shorter request.");return}
    setCapture("transcribing");
    try{const encoded=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]||"");reader.onerror=reject;reader.readAsDataURL(blob)});
     if(run!==generation.current)return;
     const result=await transcribe.mutateAsync({audio:encoded,mime:blob.type});
     deliver(result.text,run);
    }catch(e){if(run===generation.current){setCapture("idle");endSession();setError(e instanceof Error?e.message:"Unable to transcribe the recording.")}}
   };
   rec.start(250);setCapture("recording");timeout.current=window.setTimeout(()=>{if(rec.state==="recording")rec.stop()},KAI_VOICE_MAX_SECONDS*1000);
   // Stop after a speech-to-silence transition where an audio analyser is available.
   try{
    const ctx=new AudioContext();audioContext.current=ctx;
    const analyser=ctx.createAnalyser();analyser.fftSize=1024;ctx.createMediaStreamSource(mic).connect(analyser);void ctx.resume().catch(()=>{});
    const data=new Uint8Array(analyser.fftSize);let heard=false,lastSound=Date.now();
    const tick=()=>{if(run!==generation.current||rec.state!=="recording")return;analyser.getByteTimeDomainData(data);
     let sum=0;for(let i=0;i<data.length;i++){const v=(data[i]-128)/128;sum+=v*v}
     if(Math.sqrt(sum/data.length)>.018){heard=true;lastSound=Date.now()}
     if(heard&&Date.now()-lastSound>1800){rec.stop();return}animation.current=window.requestAnimationFrame(tick)};
    animation.current=window.requestAnimationFrame(tick);
   }catch{/* Stop button and bounded duration remain available. */}
  }catch(e){if(run===generation.current){clean();setCapture("idle");endSession();setError("Unable to access your microphone. Check browser permissions or type your request.")}}
 };
 const start=(followup=false)=>{if(live.current.disabled||live.current.capture!=="idle")return;if(!followup){endSession();stopSpeech();if(handsFree&&auto&&speakResponses){activeSession.current=true;sessionStarted.current=Date.now();turns.current=0;setSession(true);sessionTimer.current=window.setTimeout(()=>{cancel();stopSpeech()},120000)}}else stopSpeech();setError("");setTranscript("");setCapture("starting");const run=++generation.current;if(recordInstead||!native)void beginRecording(run);else beginNative(run)};
 const startRef=useRef(start);startRef.current=start;
 useEffect(()=>{
   if(replyId===lastReplyId.current||!reply)return;
   lastReplyId.current=replyId;
   if(!continueAfterReply)endSession();
   const next=()=>{
    if(!activeSession.current||!live.current.handsFree||!live.current.auto||document.hidden||turns.current>=5||Date.now()-sessionStarted.current>120000){endSession();return}
    const attempt=()=>{
      if(!activeSession.current||document.hidden||Date.now()-sessionStarted.current>120000){endSession();return}
      if(live.current.disabled||live.current.capture!=="idle"){followTimer.current=window.setTimeout(attempt,500);return}
      startRef.current(true)
    };
    followTimer.current=window.setTimeout(attempt,Math.max(750,15000-(Date.now()-lastCapture.current)));
   };
   if(speakResponses&&!document.hidden){playReply(reply,next)}else endSession();
 },[replyId]);
 const stop=()=>{if(recognition.current){try{recognition.current.stop()}catch{cancel()}}else if(recorder.current?.state==="recording")recorder.current.stop();else cancel()};
 const active=capture!=="idle";const canCapture=native||recording;
 return <section className="fd-kai-voice" aria-label="Talk to Kai">
   <div className="fd-kai-voice-head"><div className={"fd-kai-voice-orb "+(active?"fd-kai-voice-active":"")}><AudioLines size={29}/></div><div><span>VOICE ASSISTANT</span><h3>Talk to Kai</h3><p>Say what you want to create. Kai can draft, clarify and speak back.</p></div></div>
   <div className="fd-kai-voice-actions">
    {!active?<button className="fd-kai-voice-primary" type="button" disabled={disabled||!canCapture} onClick={()=>start(false)}><Mic size={19}/> Start voice command</button>:<><button className="fd-kai-voice-primary" type="button" disabled={capture==="transcribing"} onClick={stop}><Square size={16}/> {capture==="starting"?"Cancel microphone":capture==="transcribing"?"Transcribing…":"Finish speaking"}</button><button type="button" className="fd-kai-voice-secondary" onClick={()=>cancel()}><MicOff size={17}/> Cancel</button></>}
    {playing&&<button type="button" className="fd-kai-voice-secondary" onClick={()=>{endSession();stopSpeech()}}><Square size={16}/> Stop speaking</button>}{session&&<button type="button" className="fd-kai-voice-secondary" onClick={()=>{cancel();stopSpeech()}}>End conversation</button>}{reply&&<button type="button" className="fd-kai-voice-secondary" onClick={()=>{endSession();playReply(reply)}} disabled={active||playing||!canPlay}><Volume2 size={17}/> Replay Kai</button>}
   </div>
   <div className="fd-kai-voice-options"><label><input type="checkbox" checked={auto} onChange={e=>{setAuto(e.target.checked);if(!e.target.checked)endSession()}} disabled={active}/> Automatically submit voice commands</label><label><input type="checkbox" checked={speakResponses} onChange={e=>{onSpeakResponses(e.target.checked);if(!e.target.checked){endSession();stopSpeech()}}} disabled={!canPlay}/> Speak Kai's responses</label><label><input type="checkbox" checked={handsFree} disabled={active||!auto||!speakResponses||!canPlay} onChange={e=>{setHandsFree(e.target.checked);if(!e.target.checked)endSession()}}/> Hands-free follow-ups (up to 5 turns)</label>{native&&recording&&<label><input type="checkbox" checked={recordInstead} disabled={active} onChange={e=>setRecordInstead(e.target.checked)}/> Use audio recording instead</label>}</div>
   <div className="fd-kai-voice-options" aria-label="Voice style"><label><input type="checkbox" checked={natural} disabled={active||!naturalAvailable} onChange={e=>{endSession();stopSpeech();cachedSpeech.current=null;setNatural(e.target.checked)}}/> Natural voice · ElevenLabs</label>{natural&&<button type="button" className="fd-kai-voice-secondary" disabled={active||playing} onClick={()=>{endSession();playReply("Hi, I'm Kai. Tell me what you'd like to create today, and we'll take it from there.")}}><Volume2 size={16}/> Preview voice</button>}</div>
   <p className="fd-kai-voice-caption">{naturalAvailable?"Optional natural voice: when enabled, Kai's spoken reply text is sent to ElevenLabs for audio generation. Avoid including unnecessary confidential details.":"ElevenLabs natural voice is awaiting configuration. Your device voice remains available."}</p>
   <p role="status" className="fd-kai-voice-status">{capture==="listening"?"Listening… speak naturally.":capture==="recording"?"Recording… pause or press Finish speaking.":capture==="starting"?"Waiting for microphone permission…":capture==="transcribing"?"Turning your recording into text…":playing?"Kai is speaking…":disabled?"Kai is processing your request.":session?"Kai will listen again after speaking. End conversation at any time.":"Microphone is off."}</p>
   {reply&&<div className="fd-kai-voice-transcript"><strong>Kai:</strong> {reply}</div>}{transcript&&<div className="fd-kai-voice-transcript"><strong>Heard:</strong> {transcript}</div>}{error&&<p role="alert" className="fd-kai-voice-error">{error}</p>}
   {!canCapture&&<p role="status">Voice input isn't supported in this browser. You can still type your request.</p>}
   <p className="fd-kai-voice-caption"><CircleHelp size={14}/> Voice recognition may be processed by your browser or OpenAI. A completed agreement draft uses one AI document credit; spoken commands never send or sign documents. Hands-free follow-ups stop when you leave this tab, after five turns, or after two minutes. Review only when safely stopped.</p>
 </section>
}
