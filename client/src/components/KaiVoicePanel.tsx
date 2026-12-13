import {useEffect,useRef,useState} from "react";
import { Mic, MicOff, Volume2, Square, AudioLines, CircleHelp } from "lucide-react";
import {trpc} from "@/lib/trpc";
import {KAI_VOICE_MAX_BYTES,KAI_VOICE_MAX_SECONDS,KAI_VOICE_SILENCE_MS,KAI_VOICE_IDLE_MS,KAI_VOICE_SESSION_MS,KAI_VOICE_SESSION_TURNS,KAI_VOICE_MAX_FRAGMENTS,incompleteVoiceTurn,endVoiceConversation,recoverEmptyVoiceTurn,emptyVoiceError,mergeVoiceFragment,voiceActivity,KAI_ACKNOWLEDGMENT_DELAY_MS,shouldPlayVoiceAcknowledgment,readLiveVoiceEvent,acceptLiveTranscript} from "../../../shared/kaiVoice";
import "./kai-voice.css";
type SpeechEvent={resultIndex:number;results:ArrayLike<{isFinal:boolean;0:{transcript:string}}>};
type Recognition={lang:string;continuous:boolean;interimResults:boolean;onresult:((event:SpeechEvent)=>void)|null;onerror:((event:{error:string})=>void)|null;onend:(()=>void)|null;start():void;stop():void;abort():void};
type RecognitionConstructor=new()=>Recognition;
function recognitionConstructor(){const w=window as typeof window & {SpeechRecognition?:RecognitionConstructor;webkitSpeechRecognition?:RecognitionConstructor};return w.SpeechRecognition??w.webkitSpeechRecognition}
type Capture="idle"|"starting"|"listening"|"recording"|"transcribing";
export function KaiVoicePanel({disabled,onTranscript,reply,replyId,continueAfterReply,speakResponses,onSpeakResponses,onSessionChange,pauseSignal=0}:{disabled:boolean;onTranscript:(text:string,autoSubmit:boolean)=>void;reply:string;replyId:number;continueAfterReply:boolean;speakResponses:boolean;onSpeakResponses:(value:boolean)=>void;onSessionChange?:(active:boolean)=>void;pauseSignal?:number}){
 const [capture,setCapture]=useState<Capture>("idle"),[error,setError]=useState(""),[notice,setNotice]=useState(""),[transcript,setTranscript]=useState(""),[auto,setAuto]=useState(true),[handsFree,setHandsFree]=useState(true),[session,setSession]=useState(false);
 const native=typeof window!=="undefined"&&!!recognitionConstructor(),recording=typeof MediaRecorder!=="undefined"&&typeof navigator!=="undefined"&&!!navigator.mediaDevices?.getUserMedia;
 const [recordInstead,setRecordInstead]=useState(recording||!native);
 const streamingSupported=typeof RTCPeerConnection!=="undefined"&&typeof navigator!=="undefined"&&!!navigator.mediaDevices?.getUserMedia;
 const [streamingEnabled,setStreamingEnabled]=useState(streamingSupported),[streamingActive,setStreamingActive]=useState(false);
 const closeLiveRef=useRef<()=>void>(()=>{}),streamFallback=useRef(false);
 const livePeer=useRef<{pc:RTCPeerConnection;dc:RTCDataChannel;sessionId?:string;accepting:boolean;run:number;expected?:string;preview:string;seen:Set<string>;turnTimer?:number}|null>(null);
 const recognition=useRef<Recognition|null>(null),recorder=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),timeout=useRef<number|undefined>(undefined),generation=useRef(0);
 const audioContext=useRef<AudioContext|null>(null),sourceNode=useRef<MediaStreamAudioSourceNode|null>(null),animation=useRef<number|undefined>(undefined);
 const callback=useRef(onTranscript);callback.current=onTranscript;
 const partialTranscript=useRef("");partialTranscript.current=transcript;
 const lastPauseSignal=useRef(pauseSignal);
 const fragments=useRef(""),fragmentCount=useRef(0),emptyWindows=useRef(0),captureFailures=useRef(0);
 const activeSession=useRef(false),sessionStarted=useRef(0),turns=useRef(0),followTimer=useRef<number|undefined>(undefined),sessionTimer=useRef<number|undefined>(undefined);
 const lastReplyId=useRef(replyId),lastVoiceRequest=useRef(false),live=useRef({disabled,capture,handsFree,auto,speakResponses});
 live.current={disabled,capture,handsFree,auto,speakResponses};
 const releaseMic=()=>{closeLiveRef.current();stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(sourceNode.current){try{sourceNode.current.disconnect()}catch{}sourceNode.current=null}if(audioContext.current){void audioContext.current.close().catch(()=>{});audioContext.current=null}};
 const endSession=()=>{activeSession.current=false;releaseMic();if(followTimer.current!==undefined)window.clearTimeout(followTimer.current);followTimer.current=undefined;if(sessionTimer.current!==undefined)window.clearTimeout(sessionTimer.current);sessionTimer.current=undefined;setSession(false)};

 const transcribe=trpc.kaiVoice.transcribe.useMutation();
 const naturalStatus=trpc.kaiVoice.naturalStatus.useQuery(undefined,{retry:false});
 const naturalSpeak=trpc.kaiVoice.speak.useMutation();
 const startLive=trpc.kaiVoice.startLive.useMutation(),stopLive=trpc.kaiVoice.stopLive.useMutation();
 const stopLiveRef=useRef(stopLive.mutate);
 stopLiveRef.current=stopLive.mutate;
 const closeLive=()=>{
  const current=livePeer.current;livePeer.current=null;
  if(!current)return;
  if(current.turnTimer!==undefined)clearTimeout(current.turnTimer);
  current.accepting=false;current.dc.onmessage=null;current.dc.onclose=null;current.pc.onconnectionstatechange=null;
  try{current.dc.close();current.pc.close()}catch{}
  if(current.sessionId)stopLiveRef.current({sessionId:current.sessionId});
 };
 closeLiveRef.current=closeLive;
 const acknowledgmentRequest=trpc.kaiVoice.acknowledgments.useMutation();
 const acknowledgmentClips=useRef<{text:string;audio:string}[]>([]),ackTimer=useRef<number|undefined>(undefined),ackIndex=useRef(0),ackLoading=useRef(false);
 const warmAcknowledgments=()=>{
  if(acknowledgmentClips.current.length||ackLoading.current)return;
  ackLoading.current=true;
  void acknowledgmentRequest.mutateAsync().then(clips=>{acknowledgmentClips.current=clips}).catch(()=>{}).finally(()=>{ackLoading.current=false});
 };
 const clearAcknowledgment=()=>{if(ackTimer.current!==undefined)window.clearTimeout(ackTimer.current);ackTimer.current=undefined};
 const [playing,setPlaying]=useState(false);
 useEffect(()=>{onSessionChange?.(session||capture!=="idle"||playing);},[session,capture,playing,onSessionChange]);
 const naturalAvailable=naturalStatus.data?.available===true;
 const canPlay=naturalAvailable;
 const playbackRun=useRef(0),player=useRef<HTMLAudioElement|null>(null),audioUrl=useRef<string|null>(null);
 const cachedSpeech=useRef<{text:string;audio:string}|null>(null);
 const acknowledging=useRef(false),queuedReply=useRef<(()=>void)|null>(null),ackDeadline=useRef<number|undefined>(undefined);
 const stopSpeech=(update=true)=>{
  clearAcknowledgment();if(ackDeadline.current!==undefined)window.clearTimeout(ackDeadline.current);ackDeadline.current=undefined;acknowledging.current=false;queuedReply.current=null;playbackRun.current++;
  if(player.current){player.current.onended=null;player.current.onerror=null;player.current.pause();player.current.removeAttribute("src");player.current=null}
  if(audioUrl.current){URL.revokeObjectURL(audioUrl.current);audioUrl.current=null}
  if(update)setPlaying(false);
 };
 const playReply=(text:string,onEnd?:()=>void,ackAudio?:string)=>{
  stopSpeech();const run=playbackRun.current;acknowledging.current=!!ackAudio;
  const done=()=>{if(run===playbackRun.current){const next=queuedReply.current;stopSpeech();onEnd?.();next?.()}};
  const fail=(message:string)=>{if(run===playbackRun.current){const next=queuedReply.current;stopSpeech();if(!ackAudio){setNotice("Voice playback temporarily unavailable. You can read Kai’s response, and I’ll keep listening.");onEnd?.()}else next?.()}};
  if(ackAudio)ackDeadline.current=window.setTimeout(done,2500);
  setPlaying(true);if(!ackAudio)setError("");
  void (async()=>{
   try{
    if(!naturalAvailable)throw new Error("ElevenLabs voice is not configured yet.");
    const result=ackAudio?{audio:ackAudio}:cachedSpeech.current?.text===text?cachedSpeech.current:await naturalSpeak.mutateAsync({text:text.trim().slice(0,1500)});
    if(run!==playbackRun.current||document.hidden)return;
    if(!ackAudio)cachedSpeech.current={text,audio:result.audio};
    const audio=new Audio();player.current=audio;
    const binary=atob(result.audio),bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
    const url=URL.createObjectURL(new Blob([bytes],{type:"audio/mpeg"}));audioUrl.current=url;
    audio.src=url;audio.onended=done;audio.onerror=()=>fail("The natural voice audio could not be played.");
    await audio.play();
   }catch(e){fail(e instanceof Error?e.message:"Natural voice playback is unavailable. Read Kai's reply or try Replay Kai.")}
  })();
 };
 const acknowledgeWhileThinking=()=>{
  clearAcknowledgment();
  ackTimer.current=window.setTimeout(()=>{
   ackTimer.current=undefined;
   const clips=acknowledgmentClips.current;
   if(!shouldPlayVoiceAcknowledgment({processing:live.current.disabled,capture:live.current.capture,spoken:live.current.speakResponses,visible:!document.hidden,hasClip:clips.length>0}))return;
   const clip=clips[ackIndex.current++%clips.length];playReply(clip.text,undefined,clip.audio);
  },KAI_ACKNOWLEDGMENT_DELAY_MS);
 };
 const clean=(keepMic=false)=>{
  if(timeout.current!==undefined)window.clearTimeout(timeout.current);timeout.current=undefined;
  if(animation.current!==undefined)window.cancelAnimationFrame(animation.current);animation.current=undefined;
  if(sourceNode.current){try{sourceNode.current.disconnect()}catch{}sourceNode.current=null}
  if(keepMic){stream.current?.getAudioTracks().forEach(t=>t.enabled=false)}else releaseMic();
 };
 const cancel=(update=true)=>{
  clearAcknowledgment();lastVoiceRequest.current=false;generation.current++;fragments.current="";fragmentCount.current=0;emptyWindows.current=0;activeSession.current=false;if(sessionTimer.current!==undefined)window.clearTimeout(sessionTimer.current);sessionTimer.current=undefined;if(followTimer.current!==undefined)window.clearTimeout(followTimer.current);followTimer.current=undefined;
  if(recognition.current){try{recognition.current.abort()}catch{}recognition.current=null;}
  if(recorder.current?.state==="recording"){try{recorder.current.stop()}catch{}}
  recorder.current=null;clean();if(update){setCapture("idle");setSession(false);setNotice("");setStreamingActive(false);}
 };
 useEffect(()=>{const hidden=()=>{if(document.hidden){const partial=fragments.current.trim()||((live.current.capture==="listening"||live.current.capture==="recording")?partialTranscript.current.trim():"");if(partial)callback.current(partial,false);cancel();stopSpeech()}};document.addEventListener("visibilitychange",hidden);return()=>{document.removeEventListener("visibilitychange",hidden);cancel(false);stopSpeech(false)}},[]);
 const preservePartial=()=>{const partial=fragments.current.trim();fragments.current="";fragmentCount.current=0;emptyWindows.current=0;captureFailures.current=0;setNotice("");endSession();if(partial)callback.current(partial,false)};
 useEffect(()=>{if(pauseSignal===lastPauseSignal.current)return;lastPauseSignal.current=pauseSignal;const partial=fragments.current.trim()||((live.current.capture==="listening"||live.current.capture==="recording")?partialTranscript.current.trim():"");if(partial)callback.current(partial,false);cancel();stopSpeech();},[pauseSignal]);
 const scheduleNext=(delay=450)=>{
  if(followTimer.current!==undefined)window.clearTimeout(followTimer.current);
  const attempt=()=>{
   if(!activeSession.current||document.hidden||Date.now()-sessionStarted.current>=KAI_VOICE_SESSION_MS){preservePartial();return}
   if(live.current.disabled||live.current.capture!=="idle"){followTimer.current=window.setTimeout(attempt,250);return}
   followTimer.current=undefined;startRef.current(true)
  };
  followTimer.current=window.setTimeout(attempt,delay);
 };
 const deliver=(value:string,run:number,forcedContinuation=false)=>{
  if(run!==generation.current)return;
  const part=value.trim(),text=mergeVoiceFragment(fragments.current,part);
  setCapture("idle");
  if(part&&endVoiceConversation(part)){preservePartial();setTranscript(part);setError("");setNotice("Conversation ended.");return}
  if(!part){
   if(recoverEmptyVoiceTurn(activeSession.current,emptyWindows.current,Date.now()-sessionStarted.current)){
    emptyWindows.current++;setError("");setNotice(text?"I kept your words. Continue whenever you’re ready.":"Still listening — take your time.");scheduleNext(150);return
   }
   preservePartial();setError("");setNotice(text?"Your unfinished message is saved in the composer. Start conversation to continue.":"Conversation paused after an extended period without speech. Start conversation to resume.");return
  }
  emptyWindows.current=0;captureFailures.current=0;setNotice("");
  setTranscript(text);
  if(forcedContinuation||incompleteVoiceTurn(text)){
   fragments.current=text;fragmentCount.current++;
   if(activeSession.current){
    if(fragmentCount.current>=KAI_VOICE_MAX_FRAGMENTS){callback.current(fragments.current,false);fragments.current="";fragmentCount.current=0}
    setNotice("I’m still listening — finish your thought.");scheduleNext(150);return
   }
   preservePartial();setError("Your unfinished thought is in the message field. Continue or submit it when ready.");return;
  }
  fragments.current="";fragmentCount.current=0;turns.current++;lastVoiceRequest.current=auto;callback.current(text,auto);if(auto&&speakResponses&&canPlay)acknowledgeWhileThinking();
 };
 const beginNative=(run:number)=>{
  const Ctor=recognitionConstructor();if(!Ctor){setError("Live recognition is unavailable. Try recording instead.");setCapture("idle");preservePartial();return}
  let final="",partial="",failed=false,forced=false,silenceTimer:number|undefined;
  const rec=new Ctor();recognition.current=rec;rec.lang="en-US";rec.continuous=true;rec.interimResults=true;
  const finish=()=>{try{rec.stop()}catch{}};
  const armSilence=(ms:number)=>{if(silenceTimer!==undefined)clearTimeout(silenceTimer);silenceTimer=window.setTimeout(finish,ms)};
  rec.onresult=e=>{if(run!==generation.current)return;final="";partial="";for(let i=0;i<e.results.length;i++){const result=e.results[i];if(result.isFinal)final+=" "+result[0].transcript;else partial+=" "+result[0].transcript}setTranscript([fragments.current,final,partial].filter(Boolean).join(" ").trim());armSilence(KAI_VOICE_SILENCE_MS)};
  rec.onerror=e=>{if(run!==generation.current)return;failed=true;if(silenceTimer!==undefined)clearTimeout(silenceTimer);clean();recognition.current=null;setCapture("idle");if(e.error==="no-speech"){deliver(final,run);return}if(e.error!=="not-allowed"&&e.error!=="service-not-allowed"&&activeSession.current&&captureFailures.current++<2){fragments.current=mergeVoiceFragment(fragments.current,final);setNotice("Reconnecting your microphone…");scheduleNext(750);return}preservePartial();setError(e.error==="not-allowed"?"Microphone permission was denied. Allow microphone access or type your request.":"Voice recognition stopped. Your unfinished message is preserved if available.")};
  rec.onend=()=>{if(silenceTimer!==undefined)clearTimeout(silenceTimer);if(run!==generation.current)return;recognition.current=null;clean();if(!failed)deliver((final+" "+partial).trim(),run,forced)};
  try{rec.start();setCapture("listening");armSilence(KAI_VOICE_IDLE_MS);timeout.current=window.setTimeout(()=>{forced=true;finish()},KAI_VOICE_MAX_SECONDS*1000)}catch{setError("Unable to start voice recognition. Try recording instead.");setCapture("idle");recognition.current=null;preservePartial()}
 };
 const beginRecording=async(run:number)=>{
  if(!recording){setError("Microphone recording is unavailable on this device. Type to Kai instead.");setCapture("idle");endSession();return}
  try{
   let mic=stream.current;
   if(!mic||!mic.getAudioTracks().some(t=>t.readyState==="live")){
    releaseMic();
    // Resume the analyser during the initial user gesture, before permission resolves.
    try{audioContext.current=new AudioContext();void audioContext.current.resume().catch(()=>{})}catch{}
    mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
    if(run!==generation.current){mic.getTracks().forEach(t=>t.stop());return}
    stream.current=mic;
   }
   if(run!==generation.current)return;
   mic.getAudioTracks().forEach(t=>t.enabled=true);
   const type=["audio/webm;codecs=opus","audio/mp4","audio/webm","audio/ogg"].find(v=>MediaRecorder.isTypeSupported(v));
   const rec=new MediaRecorder(mic,type?{mimeType:type,audioBitsPerSecond:32000}:undefined);recorder.current=rec;const chunks:Blob[]=[];let bytes=0,forced=false,idle=false;
   rec.ondataavailable=e=>{if(e.data.size){bytes+=e.data.size;chunks.push(e.data)}if(bytes>KAI_VOICE_MAX_BYTES&&rec.state==="recording"){forced=true;rec.stop()}};
   rec.onerror=()=>{if(run!==generation.current)return;generation.current++;recorder.current=null;try{if(rec.state==="recording")rec.stop()}catch{}clean();setCapture("idle");if(activeSession.current&&captureFailures.current++<2){setNotice("Reconnecting your microphone…");scheduleNext(750);return}preservePartial();setError("Could not record your voice. Check microphone access.")};
   rec.onstop=async()=>{
    if(run!==generation.current)return;clean(activeSession.current);recorder.current=null;
    if(idle){deliver("",run);return}
    const blob=new Blob(chunks,{type:rec.mimeType||type||"audio/webm"});
    if(blob.size<48){deliver("",run);return}
    if(blob.size>KAI_VOICE_MAX_BYTES){setCapture("idle");preservePartial();setError("Recording is too long. Your previous words are preserved.");return}
    setCapture("transcribing");
    try{const encoded=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]||"");reader.onerror=reject;reader.readAsDataURL(blob)});
     if(run!==generation.current)return;
     const result=await transcribe.mutateAsync({audio:encoded,mime:blob.type});
     deliver(result.text,run,forced);
    }catch(e){if(run===generation.current){if(emptyVoiceError(e)){deliver("",run);return}setCapture("idle");if(activeSession.current&&captureFailures.current++<2){setNotice("The microphone briefly lost the last phrase. I’m listening again — please repeat it.");scheduleNext(750);return}preservePartial();setError(e instanceof Error?e.message:"Unable to transcribe the recording.")}}
   };
   rec.start(250);setCapture("recording");timeout.current=window.setTimeout(()=>{if(rec.state==="recording"){forced=true;rec.stop()}},KAI_VOICE_MAX_SECONDS*1000);
   // Stop after a speech-to-silence transition where an audio analyser is available.
   try{
    const ctx=audioContext.current??new AudioContext();audioContext.current=ctx;
    const analyser=ctx.createAnalyser();analyser.fftSize=1024;const source=ctx.createMediaStreamSource(mic);sourceNode.current=source;source.connect(analyser);void ctx.resume().catch(()=>{});
    const data=new Float32Array(analyser.fftSize),activity=voiceActivity();let started=Date.now(),previous=started;
    const tick=()=>{if(run!==generation.current||rec.state!=="recording")return;
     const now=Date.now();
     if(ctx.state!=="running"){previous=now;animation.current=window.requestAnimationFrame(tick);return}
     analyser.getFloatTimeDomainData(data);let sum=0;for(let i=0;i<data.length;i++)sum+=data[i]*data[i];
     const state=activity.sample(Math.sqrt(sum/data.length),now,now-previous);previous=now;
     if(state.heard&&now-state.lastSpeech>KAI_VOICE_SILENCE_MS){rec.stop();return}
     if(!state.heard&&now-started>KAI_VOICE_IDLE_MS){idle=state.peak<.001||emptyWindows.current>=2;rec.stop();return}
     animation.current=window.requestAnimationFrame(tick)};
    animation.current=window.requestAnimationFrame(tick);
   }catch{/* Stop button and bounded duration remain available. */}
  }catch(e){if(run===generation.current){clean();setCapture("idle");preservePartial();setError("Unable to access your microphone. Check browser permissions or type your request.")}}
 };
 const deliverRef=useRef(deliver);deliverRef.current=deliver;
 const scheduleRef=useRef(scheduleNext);scheduleRef.current=scheduleNext;
 const fallbackStream=(run:number)=>{
  if(run!==generation.current)return;
  streamFallback.current=true;const partial=livePeer.current?.preview;if(partial)fragments.current=mergeVoiceFragment(fragments.current,partial);closeLive();releaseMic();setStreamingActive(false);setCapture("idle");
  setNotice("Live connection interrupted. Switching to the backup microphone mode automatically.");
  if(activeSession.current){scheduleRef.current(250)}else if(recording){setCapture("starting");void beginRecording(run)}else beginNative(run);
 };
 const beginStreaming=async(run:number)=>{
  const existing=livePeer.current;
  if(existing&&existing.dc.readyState==="open"&&existing.pc.connectionState==="connected"&&stream.current?.getAudioTracks().some(t=>t.readyState==="live")){
   existing.run=run;existing.accepting=true;existing.expected=undefined;existing.preview="";
   if(existing.turnTimer!==undefined)clearTimeout(existing.turnTimer);
   try{existing.dc.send(JSON.stringify({type:"input_audio_buffer.clear"}))}catch{}
   stream.current.getAudioTracks().forEach(t=>t.enabled=true);
   setStreamingActive(true);setCapture("listening");setNotice("");return
  }
  try{
   releaseMic();
   const mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
   if(run!==generation.current||document.hidden){mic.getTracks().forEach(t=>t.stop());return}
   stream.current=mic;mic.getAudioTracks().forEach(t=>t.enabled=false);
   const pc=new RTCPeerConnection();mic.getAudioTracks().forEach(t=>pc.addTrack(t,mic));
   const dc=pc.createDataChannel("oai-events");
   const connection={pc,dc,accepting:false,run,preview:"",seen:new Set<string>()} as NonNullable<typeof livePeer.current>;
   livePeer.current=connection;
   const fail=()=>{if(livePeer.current!==connection)return;const currentRun=connection.run;
    const canRecover=connection.accepting||live.current.capture==="starting"||live.current.capture==="transcribing";
    if(canRecover)fallbackStream(currentRun);else{streamFallback.current=true;closeLive();releaseMic();setStreamingActive(false);setNotice("Live connection lost. Backup listening will resume after Kai's reply.")}
   };
   const pause=()=>{
    mic.getAudioTracks().forEach(t=>t.enabled=false);setCapture("transcribing");
    if(connection.turnTimer!==undefined)clearTimeout(connection.turnTimer);
    connection.turnTimer=window.setTimeout(()=>{if(livePeer.current===connection&&connection.accepting)fail()},15000);
   };
   dc.onmessage=event=>{
    if(livePeer.current!==connection||!connection.accepting||document.hidden)return;
    const parsed=readLiveVoiceEvent(event.data);if(!parsed)return;
    if(parsed.type==="input_audio_buffer.speech_started"){connection.expected=parsed.item_id;connection.preview="";setCapture("listening");setNotice("");}
    else if(parsed.type==="input_audio_buffer.speech_stopped"&&(!connection.expected||connection.expected===parsed.item_id)){connection.expected=parsed.item_id||connection.expected;pause()}
    else if(parsed.type==="conversation.item.input_audio_transcription.delta"&&(!connection.expected||connection.expected===parsed.item_id)){connection.preview=(connection.preview+(parsed.delta||"")).slice(0,12000);setTranscript(mergeVoiceFragment(fragments.current,connection.preview))}
    else if(acceptLiveTranscript(parsed,connection.expected,connection.accepting,connection.seen)){
     connection.seen.add(parsed.item_id!);connection.accepting=false;if(connection.turnTimer!==undefined)clearTimeout(connection.turnTimer);
     mic.getAudioTracks().forEach(t=>t.enabled=false);
     deliverRef.current(parsed.transcript||"",connection.run);
    }else if(parsed.type==="conversation.item.input_audio_transcription.failed"&&(!connection.expected||connection.expected===parsed.item_id)){connection.accepting=false;if(connection.turnTimer!==undefined)clearTimeout(connection.turnTimer);mic.getAudioTracks().forEach(t=>t.enabled=false);deliverRef.current("",connection.run)}
    else if(parsed.type==="error"){fail()}
   };
   dc.onclose=fail;pc.onconnectionstatechange=()=>{if(pc.connectionState==="failed"||pc.connectionState==="closed")fail();else if(pc.connectionState==="disconnected")window.setTimeout(()=>{if(pc.connectionState==="disconnected")fail()},5000)};
   const offer=await pc.createOffer();await pc.setLocalDescription(offer);
   if(run!==generation.current||livePeer.current!==connection)return;
   const result=await startLive.mutateAsync({sdp:pc.localDescription?.sdp||offer.sdp||""});
   if(run!==generation.current||livePeer.current!==connection){stopLiveRef.current({sessionId:result.sessionId});return}
   connection.sessionId=result.sessionId;
   await pc.setRemoteDescription({type:"answer",sdp:result.answer});
   await new Promise<void>((resolve,reject)=>{
    if(dc.readyState==="open"){resolve();return}
    const timer=window.setTimeout(()=>reject(new Error("Live connection timed out")),10000);
    dc.addEventListener("open",()=>{clearTimeout(timer);resolve()},{once:true});
   });
   if(run!==generation.current||livePeer.current!==connection||document.hidden)return;
   connection.accepting=true;mic.getAudioTracks().forEach(t=>t.enabled=true);setStreamingActive(true);setCapture("listening");setNotice("Live voice connected — speak naturally.");
  }catch{if(run===generation.current)fallbackStream(run)}
 };
 const start=(followup=false)=>{if(live.current.disabled||live.current.capture!=="idle")return;if(!followup){endSession();stopSpeech();streamFallback.current=false;setStreamingActive(false);lastVoiceRequest.current=false;captureFailures.current=0;if(auto&&speakResponses&&canPlay)warmAcknowledgments();fragments.current="";fragmentCount.current=0;emptyWindows.current=0;captureFailures.current=0;setNotice("");if(handsFree&&auto){activeSession.current=true;sessionStarted.current=Date.now();turns.current=0;setSession(true);sessionTimer.current=window.setTimeout(()=>{preservePartial();cancel();stopSpeech();setNotice("Conversation reached its 20-minute privacy limit. Your draft and conversation are saved.")},KAI_VOICE_SESSION_MS)}}else stopSpeech();setError("");if(fragments.current&&emptyWindows.current===0)setNotice("I’m still listening — finish your thought.");setTranscript(fragments.current);setCapture("starting");const run=++generation.current;if(streamingEnabled&&streamingSupported&&!streamFallback.current&&handsFree&&auto)void beginStreaming(run);else if(recordInstead||!native)void beginRecording(run);else beginNative(run)};
 const startRef=useRef(start);startRef.current=start;
 useEffect(()=>{
   if(replyId===lastReplyId.current||!reply)return;
   lastReplyId.current=replyId;clearAcknowledgment();
   if(!lastVoiceRequest.current)return;lastVoiceRequest.current=false;
   const next=()=>{
    if(!continueAfterReply){endSession();setNotice("I paused the conversation. Your request is preserved.");return}
    if(!activeSession.current||!live.current.handsFree||!live.current.auto||document.hidden){endSession();return}
    if(turns.current>=KAI_VOICE_SESSION_TURNS||Date.now()-sessionStarted.current>=KAI_VOICE_SESSION_MS){endSession();setNotice("Conversation reached its session limit. Your draft and conversation are saved.");return}
    scheduleNext(150);
   };
   if(speakResponses&&canPlay&&!document.hidden){const respond=()=>playReply(reply,next);if(acknowledging.current)queuedReply.current=respond;else respond()}else next();
 },[replyId]);
 const stop=()=>{const conn=livePeer.current;if(conn?.accepting&&conn.dc.readyState==="open"){stream.current?.getAudioTracks().forEach(t=>t.enabled=false);try{conn.dc.send(JSON.stringify({type:"input_audio_buffer.commit"}));setCapture("transcribing");if(conn.turnTimer!==undefined)clearTimeout(conn.turnTimer);conn.turnTimer=window.setTimeout(()=>{if(livePeer.current===conn&&conn.accepting)fallbackStream(conn.run)},15000)}catch{fallbackStream(conn.run)}return}if(recognition.current){try{recognition.current.stop()}catch{cancel()}}else if(recorder.current?.state==="recording")recorder.current.stop();else cancel()};
 const active=capture!=="idle";const canCapture=native||recording||streamingSupported;
 return <section className="fd-kai-voice" aria-label="Talk to Kai">
   <div className="fd-kai-voice-head"><div className={"fd-kai-voice-orb "+(active?"fd-kai-voice-active":"")}><AudioLines size={29}/></div><div><span>VOICE ASSISTANT</span><h3>Talk to Kai</h3><p>Start once, then speak naturally. Kai will listen again automatically after every reply.</p></div></div>
   <div className="fd-kai-voice-actions">
    {!active&&!session?<button className="fd-kai-voice-primary" type="button" disabled={disabled||playing||session||!canCapture} onClick={()=>start(false)}><Mic size={19}/> {handsFree&&auto?"Start conversation":"Start voice command"}</button>:active?<><button className="fd-kai-voice-secondary" type="button" disabled={capture==="transcribing"} onClick={stop}><Square size={16}/> {capture==="starting"?"Cancel microphone":capture==="transcribing"?"Transcribing…":"Finish speaking"}</button><button type="button" className="fd-kai-voice-secondary" onClick={()=>cancel()}><MicOff size={17}/> Cancel</button></>:null}
    {playing&&<button type="button" className="fd-kai-voice-secondary" onClick={()=>{stopSpeech();if(activeSession.current)scheduleNext(150)}}><Square size={16}/> Stop speaking</button>}{playing&&session&&!disabled&&<button type="button" className="fd-kai-voice-secondary" onClick={()=>{stopSpeech();scheduleNext(150)}}><Mic size={16}/> Interrupt Kai</button>}{session&&<button type="button" className="fd-kai-voice-primary" onClick={()=>{preservePartial();cancel();stopSpeech()}}>End conversation</button>}{reply&&<button type="button" className="fd-kai-voice-secondary" onClick={()=>{endSession();playReply(reply)}} disabled={active||playing||session||!canPlay}><Volume2 size={17}/> Replay Kai</button>}
   </div>
   <details className="fd-kai-voice-advanced"><summary>Voice settings</summary><div className="fd-kai-voice-options">{streamingSupported&&<label><input type="checkbox" checked={streamingEnabled} disabled={active||session} onChange={e=>setStreamingEnabled(e.target.checked)}/> Live streaming (recommended)</label>}<label><input type="checkbox" checked={auto} onChange={e=>{setAuto(e.target.checked);if(!e.target.checked)endSession()}} disabled={active||session}/> Automatically submit voice commands</label><label><input type="checkbox" checked={speakResponses&&canPlay} onChange={e=>{onSpeakResponses(e.target.checked);if(!e.target.checked){endSession();stopSpeech()}}} disabled={!canPlay||session}/> Speak Kai's responses with ElevenLabs</label><label><input type="checkbox" checked={handsFree} disabled={active||session||!auto} onChange={e=>{setHandsFree(e.target.checked);if(!e.target.checked)endSession()}}/> Continuous conversation (up to 24 turns)</label>{native&&recording&&<label><input type="checkbox" checked={recordInstead} disabled={active||session} onChange={e=>setRecordInstead(e.target.checked)}/> Patient listening in backup mode</label>}</div></details>
   <div className="fd-kai-voice-options" aria-label="Voice style"><strong>{naturalAvailable?"Natural voice · ElevenLabs active":naturalStatus.isPending?"Checking natural voice…":"Natural voice unavailable · text replies only"}</strong>{naturalAvailable&&<button type="button" className="fd-kai-voice-secondary" disabled={active||playing||session} onClick={()=>{endSession();playReply("Hi, I'm Kai. Tell me what you'd like to create today, and we'll take it from there.")}}><Volume2 size={16}/> Preview voice</button>}</div>
   <p className="fd-kai-voice-caption">When you start a voice command with spoken replies enabled, Kai's reply text is sent to ElevenLabs to generate audio. Turn spoken replies off for text only. Avoid unnecessary confidential details. Kai never uses your device's synthetic voice.</p>
   <p role="status" className="fd-kai-voice-status">{capture==="listening"?(streamingActive?"Live listening… speak naturally.":"Listening… speak naturally."):capture==="recording"?"Listening… take your time. Kai waits for a longer pause.":capture==="starting"?"Connecting microphone… wait for Live listening.":capture==="transcribing"?"Turning your recording into text…":playing?"Kai is speaking…":disabled?"Kai is processing your request.":session?"Conversation active — you do not need to press Start again.":"Microphone is off."}</p>
   {reply&&<div className="fd-kai-voice-transcript"><strong>Kai:</strong> {reply}</div>}{transcript&&<div className="fd-kai-voice-transcript"><strong>Heard:</strong> {transcript}</div>}{notice&&<p role="status" className="fd-kai-voice-status">{notice}</p>}{error&&<p role="alert" className="fd-kai-voice-error">{error}</p>}
   {!canCapture&&<p role="status">Voice input isn't supported in this browser. You can still type your request.</p>}
   <p className="fd-kai-voice-caption"><CircleHelp size={14}/> Live speech is streamed to OpenAI for transcription only during your active voice session. A recording fallback is available if live voice cannot connect. A completed agreement draft uses one AI document credit; spoken commands never send or sign documents. Conversation starts only when you choose Start conversation. Kai keeps the microphone ready during the session, but disables its audio track while processing or speaking. Kai stops after leaving the tab, 24 turns, 20 minutes, or when you say “stop listening.” Review only when safely stopped.</p>
 </section>
}
