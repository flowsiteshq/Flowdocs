import { workspaceDraftScope } from "@/lib/workspaceSelection";
import {useEffect,useRef,useState} from "react";
import {clearKaiResume, readKaiResume, saveKaiResume, type KaiMode as Mode, type KaiMessage as Message} from "@/lib/kaiResume";
import "@/components/kai-resume.css";
import {useAuth} from "@/_core/hooks/useAuth";
import {trpc} from "@/lib/trpc";
import {Button} from "@/components/ui/button";
import {US_STATES,explicitReviewStates,skipJurisdictionAnswer,stateName,agreementResearchName,type StateCode,type JurisdictionResearchResult} from "../../../shared/jurisdictionReview";
import {AGREEMENT_PROFILES} from "../../../shared/kaiAgreementKnowledge";
import {blankKaiSigner,captureKaiSigner,kaiSigningPrompt,kaiSignersSchema} from "../../../shared/kaiSigning";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {ArrowRight, CircleAlert, Crown, FileText, Send, Sparkles} from "lucide-react";
import {Link, useSearch, useLocation} from "wouter";
import {toast} from "sonner";
import {KAI_FREE_LIMIT,KAI_LIMITS} from "../../../shared/plans";
import "./kai-redesign.css";
import {KaiVoicePanel} from "@/components/KaiVoicePanel";
import {voiceAction,voiceAnnouncement,mergeVoiceRequest,shouldRetryVoiceCooldown,KAI_VOICE_COOLDOWN_SECONDS,voiceSigningIntent,kaiLocalDate,buildKaiConversationContext} from "../../../shared/kaiVoice";

export default function KaiPage(){
 const {user}=useAuth();
 const search=useSearch();
 const params=new URLSearchParams(search);
 const rawId=Number(params.get("document"));
 const documentId=Number.isSafeInteger(rawId)&&rawId>0?rawId:undefined;
 return <KaiConversation key={String(user ? workspaceDraftScope(user) : undefined)+":"+String(documentId??"workspace")+":"+search} userId={user ? workspaceDraftScope(user) : undefined} documentId={documentId} requestedMode={params.get("mode")} voiceRequested={params.get("voice")==="1"} />;
}
function KaiConversation({userId,documentId,requestedMode,voiceRequested}:{userId?:number|string;documentId?:number;requestedMode:string|null;voiceRequested:boolean}){
 const initial=()=>{
   const saved=userId?readKaiResume(userId,documentId):null;
   const fallback:Mode=requestedMode==="review"||requestedMode==="help"?requestedMode:"draft";
   return {mode:saved?.mode??fallback,messages:saved?.messages??[],input:saved?.input??"",workflowId:saved?.workflowId??crypto.randomUUID(),completed:saved?.completed??false,signingRequested:saved?.signingRequested??false,signingRecipients:saved?.signingRecipients??[blankKaiSigner()],signingCollect:saved?.signingCollect??false,jurisdictionState:saved?.jurisdictionState as StateCode|undefined,jurisdictionSkipped:saved?.jurisdictionSkipped??false,jurisdictionPending:saved?.jurisdictionPending as {action:"generate"|"revise";prompt:string}|undefined,stateReview:saved?.stateReview??null as JurisdictionResearchResult|null,stateReviewUnavailable:saved?.stateReviewUnavailable??false,pendingVoiceRevision:saved?.pendingVoiceRevision??false,pendingVoiceDraft:saved?.pendingVoiceDraft??(!saved?.completed&&!!saved?.messages.some(m=>m.role==="user"&&voiceAction(m.content,saved?.mode??fallback,false,false)==="generate"))};
 };
 const [state,setState]=useState(initial);
 const [,navigate]=useLocation();
 const {mode,messages,input,workflowId,completed}=state;
 const [storageFailed,setStorageFailed]=useState(false);
 const [voiceOpen,setVoiceOpen]=useState(voiceRequested),[spoken,setSpoken]=useState(true),[voiceReply,setVoiceReply]=useState(""),[voiceReplyId,setVoiceReplyId]=useState(0),[voiceContinue,setVoiceContinue]=useState(true);
 const [requestBusy,setRequestBusy]=useState(false),[retryQueued,setRetryQueued]=useState(false);
 const inFlight=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const announce=(text:string,followup=true)=>{setVoiceReply(text);setVoiceContinue(followup);setVoiceReplyId(n=>n+1)};
 const detail=trpc.documents.detail.useQuery({id:documentId??1},{enabled:!!documentId});
 const validDraft=!documentId||detail.data?.document.status==="draft";
 const update=(next:typeof state)=>{
   setState(next);
   if(userId) setStorageFailed(!saveKaiResume(userId,documentId,next));
 };
 useEffect(()=>{
   if(!userId||documentId)return;
   try{
     const raw=sessionStorage.getItem("flowdocs_kai_prompt");
     if(!raw)return;
     const draft=JSON.parse(raw);
     if(draft.userId===userId&&typeof draft.value==="string"&&["draft","review","help"].includes(draft.mode)){
       sessionStorage.removeItem("flowdocs_kai_prompt");
       if(!messages.length&&!input.trim())update({...state,mode:draft.mode,messages:[],input:draft.value.slice(0,12000)});
       else if(!input.trim())update({...state,input:draft.value.slice(0,12000)});
       else toast.error("Your unfinished Kai message is still here. Finish it before starting another.");
     }
   }catch{}
 },[userId,documentId]);
 const available=trpc.kai.available.useQuery(undefined,{retry:false});
 const workflow=trpc.kai.workflow.useQuery({workflowId},{enabled:!!userId,retry:false});
 const chat=trpc.kai.chat.useMutation();
 const quickPrepare=trpc.studio.save.useMutation({onError:e=>toast.error(e.message)});
 const utils=trpc.useUtils();
 const allowance=available.data;
 const remaining=allowance?Math.max(0,allowance.limit-allowance.used):0;
 const ready=validDraft&&available.isSuccess&&allowance?.configured&&allowance.limit>0;
 const locked=available.isSuccess&&allowance?.configured&&remaining===0;
 useEffect(()=>{
   if(workflow.data?.completed&&workflow.data.output&&!completed&&!chat.isPending&&!requestBusy){
     const output=workflow.data.output;
     update({...state,completed:true,messages:messages.some(m=>m.role==="assistant"&&m.content===output)?messages:[...messages,{role:"assistant",content:output}]});
   }
 },[workflow.data,completed,chat.isPending]);
 const reset=(nextMode:Mode=mode)=>{
   if((messages.length||input.trim())&&!window.confirm("Start a new Kai task? This replaces the open conversation in this tab."))return;
   if(userId)clearKaiResume(userId,documentId);setVoiceReply("");
   update({mode:nextMode,messages:[],input:"",workflowId:crypto.randomUUID(),completed:false,pendingVoiceDraft:false,pendingVoiceRevision:false,signingRequested:false,signingRecipients:[blankKaiSigner()],signingCollect:false,jurisdictionState:undefined,jurisdictionSkipped:false,jurisdictionPending:undefined,stateReview:null,stateReviewUnavailable:false});chat.reset();
 };
 const send=async(action:"discuss"|"generate"|"revise",voicePrompt?:string,preparing=false,jurisdictionOverride?:{state?:StateCode;skip?:boolean})=>{
   if(!ready||inFlight.current||chat.isPending||(action==="generate"&&(!remaining||completed))||(action==="revise"&&!completed))return;
   const prompt=voicePrompt?.trim()||input.trim()||(action==="generate"&&messages.length?"Generate the completed "+(mode==="review"?"contract review":"agreement draft")+" using our conversation.":"");
   if(!prompt)return;
   const mentioned=explicitReviewStates(prompt,true);
   const jurisdictionState=(jurisdictionOverride?.skip||skipJurisdictionAnswer(prompt))?undefined:jurisdictionOverride?.state??(mentioned.length===1?mentioned[0]:state.jurisdictionState);
   const jurisdictionSkipped=jurisdictionOverride?.skip??(jurisdictionState?false:state.jurisdictionSkipped||skipJurisdictionAnswer(prompt));
   if(action!=="discuss"&&(!jurisdictionState&&!jurisdictionSkipped||mentioned.length>1&&!jurisdictionOverride?.state&&!state.jurisdictionState)){
     const question="Which U.S. state is relevant to this agreement? For example, where the property, work or customer transaction is located. If you’re not sure, say skip for a general draft.";
     update({...state,input:prompt,jurisdictionPending:{action,prompt},pendingVoiceDraft:action==="generate"||state.pendingVoiceDraft,signingRequested:state.signingRequested||preparing||voiceSigningIntent(prompt)});
     if(voicePrompt!==undefined)announce(question);else toast.info(question);
     return;
   }

   const context=documentId&&detail.data?.document.title&&!messages.length?"Draft title: "+detail.data.document.title+"\n\n":"";
   const next=buildKaiConversationContext(messages,context+prompt);
   const requestedSigning=state.signingRequested||preparing||voiceSigningIntent(prompt);
   // A voice retry is bounded to one confirmed pre-reservation cooldown.
   // Preserve the exact unsent text and workflow, not a duplicate instruction.
   const pending=action==="generate"&&!completed;
   const saved={...state,input:prompt,jurisdictionState,jurisdictionSkipped,jurisdictionPending:undefined,stateReview:state.stateReview?.state===jurisdictionState?state.stateReview:null,stateReviewUnavailable:state.jurisdictionState===jurisdictionState&&state.stateReviewUnavailable,pendingVoiceDraft:pending||state.pendingVoiceDraft,pendingVoiceRevision:preparing||action==="revise"||state.pendingVoiceRevision,signingRequested:requestedSigning};
   update(saved);inFlight.current=true;setRequestBusy(true);
   try{
     const payload={mode,workflowId,action,messages:next,voice:voicePrompt!==undefined,localDate:kaiLocalDate(),signingRequested:requestedSigning,jurisdictionState};
     let result:Awaited<ReturnType<typeof chat.mutateAsync>>;
     try{result=await chat.mutateAsync(payload)}
     catch(e){
       const err=e as {message?:string;data?:{code?:string}};
       if(voicePrompt===undefined||!shouldRetryVoiceCooldown({message:err.message,code:err.data?.code})||document.hidden)throw e;
       setRetryQueued(true);
       await new Promise(resolve=>window.setTimeout(resolve,(KAI_VOICE_COOLDOWN_SECONDS+0.5)*1000));
       if(!mounted.current||document.hidden)throw e;
       setRetryQueued(false);result=await chat.mutateAsync(payload);
     }
     if(!mounted.current)return;
     update({...saved,messages:[...messages,{role:"user",content:prompt},{role:"assistant",content:result.reply}],input:"",completed:result.completed,stateReview:result.stateReviewUnavailable?null:result.stateReview??saved.stateReview,stateReviewUnavailable:result.stateReviewUnavailable||(!result.stateReview&&saved.stateReviewUnavailable),signingRequested:requestedSigning,signingCollect:requestedSigning&&result.kind==="document"||state.signingCollect,pendingVoiceDraft:action==="generate"&&!result.completed,pendingVoiceRevision:result.completed&&(preparing||result.kind==="clarification"||action==="discuss"&&state.pendingVoiceRevision)});
     if(result.charged)toast.success("Document completed · 1 AI document credit used");
     if(voicePrompt!==undefined)announce((requestedSigning&&result.kind==="document"?"Got it. Your agreement draft is saved. Who needs to sign? Tell me their full name and exact email address.":voiceAnnouncement(result.reply,result.completed,mode,action,result.kind)));
   }catch(e){
     if(!mounted.current)return;
     if(voicePrompt!==undefined){
       const err=e as {message?:string;data?:{code?:string}};
       const cooldown=shouldRetryVoiceCooldown({message:err.message,code:err.data?.code});
       const message=cooldown?"I kept your request. Kai is briefly cooling down; say retry when you are ready.":err.data?.code==="CONFLICT"?"An earlier request is still processing. I kept your request. Wait for it to finish, then try again.":"I couldn’t complete the draft. I saved your request and will pause here rather than repeat it. Nothing has been sent.";
       announce(message,false);
     }
   }
   finally{inFlight.current=false;if(mounted.current){setRequestBusy(false);setRetryQueued(false);void available.refetch();void utils.kai.workflow.invalidate({workflowId});}}
 };
 const signingTurn=(text:string)=>{
   const recipients=captureKaiSigner(state.signingRecipients,text)??state.signingRecipients;
   if(kaiSignersSchema.safeParse(recipients).success&&(voiceSigningIntent(text)||/^(?:yes|okay|ok|go ahead|ready|done|send|continue|prepare sending|no more signers)[.!?]*$/i.test(text.trim()))){
     const reply="I'll prepare the signature fields and open the final review. Nothing has been sent.";
     update({...state,signingRequested:true,signingCollect:true,signingRecipients:recipients,input:"",messages:[...messages,{role:"user",content:text},{role:"assistant",content:reply}]});
     announce(reply,false);void prepareSigningPacket(recipients);return;
   }
   const reply=kaiSigningPrompt(recipients);
   update({...state,signingRequested:true,signingCollect:true,signingRecipients:recipients,pendingVoiceRevision:false,input:"",messages:[...messages,{role:"user",content:text},{role:"assistant",content:reply}]});
   announce(reply);
 };
 const prepareSigningPacket=async(recipients=state.signingRecipients)=>{
   const output=workflow.data?.output;
   if(!output||quickPrepare.isPending||requestBusy)return;
   const parsed=kaiSignersSchema.safeParse(recipients);
   if(!parsed.success){toast.error("Enter and verify a valid name and distinct email for each signer.");return}
   const title=output.split(/\n/).find(line=>line.trim())?.replace(/^#+\s*/,"").trim().slice(0,120)||"Agreement draft";
   try{const result=await quickPrepare.mutateAsync({title,body:output,prepare:true,quickSigners:parsed.data});void utils.documents.list.invalidate();navigate("/send/"+result.id+"?kai=1")}catch{}
 };
 const receiveVoice=(text:string,autoSubmit:boolean)=>{
   if(!autoSubmit){update({...state,input:mergeVoiceRequest(input,text)});return}
   if(inFlight.current||quickPrepare.isPending)return;
   if(state.jurisdictionPending){
     const states=explicitReviewStates(text,true);
     const chosen=states.length===1?states[0]:undefined;
     const skip=skipJurisdictionAnswer(text);
     if(chosen||skip||(!states.length&&state.jurisdictionState&&/^(?:continue|go ahead|yes|okay|ok)[.!?]*$/i.test(text.trim()))){
       const selected=chosen??(skip?undefined:state.jurisdictionState);
       const original=state.jurisdictionPending.prompt;
       const combined=original+"\n"+(selected?"State for review: "+stateName(selected)+".":"State unknown; proceed with a general draft for review.");
       void send(state.jurisdictionPending.action,combined,voiceSigningIntent(original),{state:selected,skip});return;
     }
     announce("Please name one state for this review, or say skip if the state hasn’t been confirmed.");return;
   }

   if(completed&&mode==="draft"&&state.signingCollect&&!/\b(?:revise|change|modify|correct|update|edit|cancel signing setup)\b/i.test(text)){signingTurn(text);return}
   if(!ready||chat.isPending){update({...state,input:mergeVoiceRequest(input,text)});announce("I captured your request. Please wait for Kai to become available.",true);return}
   const action=voiceAction(mergeVoiceRequest(input,text),mode,completed,state.pendingVoiceDraft,state.pendingVoiceRevision);
   if(action==="prepare"){signingTurn(mergeVoiceRequest(input,text));return}
   if(action==="new-task"){
     const answer=voiceAnnouncement("",completed,mode,action);
     update({...state,messages:[...messages,{role:"user",content:text},{role:"assistant",content:answer}]});announce(answer,true);return;
   }
   const prompt=mergeVoiceRequest(input,text);
   if(action==="generate"&&!remaining){update({...state,input:prompt});announce("Your AI document credit balance is empty. You can still ask questions or revise an existing draft.",true);return}
   update({...state,input:prompt});void send(action,prompt,voiceSigningIntent(prompt));
 };
 return <div className="fd-kai-page">
   <header className="fd-kai-page-hero"><div><span className="fd-kai-eyebrow"><Sparkles size={15}/> YOUR AI DOCUMENT ASSISTANT</span><h1>Meet <em>Kai.</em></h1><p>Draft, review and understand agreements with a little help from AI.</p></div><img src="/kai-dashboard.webp" alt="" aria-hidden="true"/></header>
   <div className="fd-kai-page-grid">
    <section className="fd-kai-chat-card">
      <div className="fd-kai-chat-title"><h2>How can I help?</h2><button type="button" className="fd-kai-plan-link" aria-expanded={voiceOpen} onClick={()=>{setVoiceOpen(!voiceOpen)}}>{voiceOpen?"Hide voice assistant":"Talk to Kai · Voice mode"}</button><div className="fd-kai-modes">{(["draft","review","help"] as const).map(m=><Button key={m} variant={mode===m?"default":"outline"} disabled={chat.isPending||requestBusy} onClick={()=>{if(m!==mode)reset(m);}}>{m==="draft"?"Create agreement":m==="review"?"Review contract":"Ask Kai"}</Button>)}</div></div>
      {mode==="draft"&&!messages.length&&<details style={{marginBottom:12}}><summary style={{cursor:"pointer",color:"#3775ca",fontWeight:600}}>Explore {AGREEMENT_PROFILES.length} agreement types</summary><p className="fd-kai-disclaimer">Choose a starting point or describe any agreement in your own words. These are drafting guides, not pre-approved legal forms.</p><select aria-label="Choose an agreement type" style={{width:"100%",padding:10,borderRadius:8,border:"1px solid var(--border)",background:"transparent"}} defaultValue="" disabled={!!input.trim()||chat.isPending||requestBusy} onChange={e=>{const profile=AGREEMENT_PROFILES.find(p=>p.id===e.target.value);if(profile)update({...state,input:"I'd like to create a "+profile.title+". Please ask me for the details."})}}><option value="">Select agreement type</option>{Array.from(new Set(AGREEMENT_PROFILES.map(p=>p.category))).map(category=><optgroup key={category} label={category}>{AGREEMENT_PROFILES.filter(p=>p.category===category).map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</optgroup>)}</select></details>}
      {<div className="fd-kai-notice"><div style={{width:"100%"}}><strong>State for legal review</strong><p>{state.jurisdictionPending?"Choose the state to continue your agreement.":"Kai can research current state and federal rules for the agreement type. This does not select governing law."}</p><select aria-label="State for Kai legal review" style={{width:"100%",padding:9,border:"1px solid var(--border)",borderRadius:8,background:"transparent"}} disabled={chat.isPending||requestBusy} value={state.jurisdictionState??(state.jurisdictionSkipped?"skip":"")} onChange={e=>{const value=e.target.value;update({...state,jurisdictionState:US_STATES.some(([code])=>code===value)?value as StateCode:undefined,jurisdictionSkipped:value==="skip",jurisdictionPending:undefined,stateReview:null,stateReviewUnavailable:false})}}><option value="">Select U.S. state</option>{US_STATES.map(([code,name])=><option key={code} value={code}>{name}</option>)}<option value="skip">Not confirmed — general draft only</option></select><small>Research uses the state and public agreement type only; no customer names, email or contract text are sent to web search.</small>{completed&&state.jurisdictionState&&!state.stateReview&&<Button type="button" variant="outline" disabled={!ready||requestBusy||chat.isPending} onClick={()=>void send("revise","Review and revise the saved draft for current official state requirements. Preserve confirmed terms and flag any uncertainty.",false)}>Research and review current draft · Free</Button>}{state.stateReview&&state.stateReview.state===state.jurisdictionState&&<details style={{marginTop:9}}><summary style={{cursor:"pointer"}}>Official-source review · {stateName(state.stateReview.state)} · {agreementResearchName(state.stateReview)}</summary><p style={{whiteSpace:"pre-wrap"}}>{state.stateReview.summary}</p>{state.stateReview.sources.map(source=><p key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title} ↗</a></p>)}<small>Research retrieved {new Date(state.stateReview.researchedAt).toLocaleString()}. Verify applicability and mandatory notices; not a compliance certification.</small></details>}{state.stateReviewUnavailable&&<p role="alert">Current official-source research was unavailable. Retry or select general draft only; verify applicable law before signing.</p>}</div></div>}
      {available.isPending?<div className="fd-kai-notice" role="status">Checking your AI document credits…</div>:available.isError?<div className="fd-kai-notice fd-kai-warning" role="alert"><CircleAlert size={20}/><div><strong>Unable to check your credits</strong><p>Try again before sending a request.</p><button onClick={()=>available.refetch()}>Retry</button></div></div>:!allowance?.configured?<div className="fd-kai-notice fd-kai-warning" role="status"><CircleAlert size={20}/><div><strong>Kai is temporarily unavailable</strong><p>The AI service is not configured. Your document workspace is still available.</p></div></div>:locked?<div className="fd-kai-notice fd-kai-warning" role="status"><Crown size={22}/><div><strong>{allowance.limit?"You've used all your AI document credits":"AI document credits required"}</strong><p>{allowance.limit?"You can still ask questions and revise existing work. Upgrade or wait for next month to generate another document.":"Choose an active subscription to unlock Kai."} Document drafting and signing workflows remain available according to your plan.</p><Link className="fd-kai-plan-link" href="/upgrade">View plans <ArrowRight size={15}/></Link></div></div>:<div className="fd-kai-notice"><Sparkles size={20}/><div><strong>{allowance.tier==="free"?"Your free AI document credits are active":"Your AI document credits are active"}</strong><p>{remaining} of {allowance.limit} document credits remaining this month. Questions and revisions are free within fair-use limits.</p></div></div>}
      {documentId&&<div className="fd-kai-resume-status">{detail.isLoading?"Loading draft…":validDraft?<>Working on: <strong>{detail.data?.document.title}</strong> <Link href={"/documents/"+documentId}>Back to draft</Link></>:"This draft is no longer available."}</div>}
      {completed&&mode==="draft"&&workflow.data?.output&&<div className="fd-kai-notice"><FileText size={20}/><div style={{width:"100%"}}><strong>{state.signingRequested?"Prepare for signing":"Your agreement is ready to edit"}</strong><p>Review the full agreement before sending. Kai can automatically prepare signature and date fields for each recipient.</p><Link className="fd-kai-plan-link" href={"/studio?kai="+workflowId+(documentId&&!detail.data?.document.fileKey?"&draft="+documentId:"")}>Review or edit in Document Studio <ArrowRight size={15}/></Link>{state.signingRequested?<div style={{display:"grid",gap:8,marginTop:12}}>{state.signingRecipients.map((r,i)=><div key={i} style={{display:"flex",gap:8,flexWrap:"wrap"}}><Input aria-label={"Signer "+(i+1)+" name"} placeholder="Full name" value={r.name} onChange={e=>update({...state,signingRecipients:state.signingRecipients.map((v,j)=>j===i?{...v,name:e.target.value}:v)})} maxLength={120}/><Input aria-label={"Signer "+(i+1)+" email"} type="email" placeholder="Exact email address" value={r.email} onChange={e=>update({...state,signingRecipients:state.signingRecipients.map((v,j)=>j===i?{...v,email:e.target.value}:v)})}/>{state.signingRecipients.length>1&&<Button variant="ghost" type="button" onClick={()=>update({...state,signingRecipients:state.signingRecipients.filter((_,j)=>j!==i)})}>Remove</Button>}</div>)}<Button variant="outline" type="button" disabled={state.signingRecipients.length>=10} onClick={()=>update({...state,signingRecipients:[...state.signingRecipients,blankKaiSigner()],signingCollect:true})}>Add signer</Button><Button type="button" disabled={!kaiSignersSchema.safeParse(state.signingRecipients).success||quickPrepare.isPending||requestBusy} onClick={()=>void prepareSigningPacket()}>{quickPrepare.isPending?"Preparing PDF and fields…":"Review and prepare sending"} <ArrowRight size={16}/></Button><small>Nothing is emailed until you review the PDF and confirm Send request.</small></div>:<Button type="button" onClick={()=>update({...state,signingRequested:true,signingCollect:true})}>Prepare for signing</Button>}</div></div>}<div className="fd-kai-resume-status" role="status">{storageFailed?"Unable to save this conversation in your browser. Keep this tab open.":messages.length||input.trim()?"Your conversation is saved in this tab, including during checkout.":"Your conversation will be saved in this browser tab as you work."}{(messages.length>0||!!input.trim())&&<button type="button" disabled={chat.isPending||requestBusy} onClick={()=>{reset()}}>Start new task</button>}</div>
      {voiceOpen&&<KaiVoicePanel key={workflowId} disabled={!ready||chat.isPending||requestBusy||quickPrepare.isPending} onTranscript={receiveVoice} reply={voiceReply} replyId={voiceReplyId} continueAfterReply={voiceContinue} speakResponses={spoken} onSpeakResponses={setSpoken}/>}
      <section aria-live="polite" className="fd-kai-messages">{messages.map((m,i)=><article key={i} className={"fd-kai-message "+(m.role==="user"?"fd-kai-user":"fd-kai-assistant")}><strong>{m.role==="user"?"You":"Kai"}</strong><p>{m.content}</p></article>)}{(chat.isPending||requestBusy)&&<article className="fd-kai-message fd-kai-assistant" role="status"><strong>Kai</strong><p>{retryQueued?"Your voice request is queued briefly. Kai will continue automatically…":"Thinking about your request…"}</p></article>}{messages.length===0&&!chat.isPending&&!requestBusy&&<div className="fd-kai-welcome"><FileText size={30}/><strong>{mode==="draft"?"Let's draft your next agreement.":mode==="review"?"Let's review your agreement.":"What would you like to know?"}</strong><p>{mode==="draft"?"Tell me what you need, who is involved, and the key terms.":mode==="review"?"Paste the agreement text and describe what you want to understand.":"Ask about a document or an agreement."}</p></div>}</section>
      <form onSubmit={e=>{e.preventDefault();if(state.jurisdictionPending&&(explicitReviewStates(input,true).length===1||skipJurisdictionAnswer(input))){const selected=explicitReviewStates(input,true)[0];const original=state.jurisdictionPending.prompt;void send(state.jurisdictionPending.action,original+"\n"+(selected?"State for review: "+stateName(selected):"Proceed with a general draft."),voiceSigningIntent(original),{state:selected,skip:!selected});return;}if(completed&&mode==="draft"&&(state.signingCollect||voiceSigningIntent(input)))signingTurn(input);else void send("discuss");}} className="fd-kai-composer">
        <label htmlFor="kai-message">Your message</label><Textarea id="kai-message" aria-label="Message Kai" value={input} maxLength={12000} disabled={chat.isPending||requestBusy} onChange={e=>update({...state,input:e.target.value})} placeholder={mode==="review"?"Paste contract text for review and summary…":"Describe your agreement or ask a question…"} rows={5}/>
        <p className="fd-kai-disclaimer">Text you submit is processed by OpenAI. Remove unnecessary confidential or personal information. Drafts and reviews require human verification.</p>
        <div className="fd-kai-submit-row">
          <div className="fd-kai-credit-actions">
            <Button type="submit" variant="outline" disabled={!ready||!input.trim()||chat.isPending||requestBusy}>{chat.isPending?"Kai is working…":"Ask Kai · Free"} <Send size={16}/></Button>
            {mode!=="help"&&(completed?<Button type="button" disabled={!ready||!input.trim()||chat.isPending||requestBusy} className="fd-kai-send" onClick={()=>void send("revise")}>Revise {mode==="review"?"review":"draft"} · Free <Sparkles size={16}/></Button>:<Button type="button" disabled={!ready||locked||(!input.trim()&&!messages.length)||chat.isPending||requestBusy} className="fd-kai-send" onClick={()=>void send("generate")}>Generate {mode==="review"?"review":"draft"} · 1 credit <Sparkles size={16}/></Button>)}
            {locked&&!completed&&<Link className="fd-kai-plan-link fd-kai-blue" href="/upgrade">Get more credits <ArrowRight size={16}/></Link>}
          </div>
          <span>{input.length.toLocaleString()} / 12,000</span>
        </div>
        <p className="fd-kai-disclaimer">{completed?"This task has already used its document credit. Revise the same deliverable without another credit, or start a new task for a different document.":"Discuss the details at no credit cost. Generate when ready; a credit is used only for a completed draft or review."}</p>
        {chat.error&&!requestBusy&&<div role="alert" className="fd-kai-notice fd-kai-warning"><div><p>{chat.error.message}</p><Link className="fd-kai-plan-link" href="/create">Use an instant starter <ArrowRight size={15}/></Link></div></div>}
      </form>
    </section>
    <aside className="fd-kai-allowance-card"><div className="fd-kai-card-head"><Crown size={21}/><h2>AI document credits</h2></div><p className="fd-kai-plan-type">{allowance?.tier==="free"?"Free workspace":allowance?.tier==="paid"?"Paid subscription":allowance?.tier==="owner"?"Owner testing access":"Your workspace"}</p><div className="fd-kai-remaining"><strong>{available.isSuccess?remaining:"—"}</strong><span>credits remaining</span></div>{allowance&&allowance.limit>0&&<><div className="fd-kai-progress" role="progressbar" aria-label="AI document credits used" aria-valuenow={Math.min(allowance.used,allowance.limit)} aria-valuemin={0} aria-valuemax={allowance.limit}><span style={{width:Math.min(100,allowance.used/allowance.limit*100)+"%"}}/></div><p>{allowance.used} used / {allowance.limit} monthly credits</p></>}
      <p>One credit per completed draft or contract review. Questions, clarifications and revisions of the same document do not use credits. Monthly credits reset at the start of each calendar month (UTC). Fair-use limits apply.</p>
      <div className="fd-kai-package-list"><strong>AI document credits per month</strong><div><span>Free trial (verified Google account)</span><b>{KAI_FREE_LIMIT}</b></div><div><span>Starter</span><b>{KAI_LIMITS.starter}</b></div><div><span>Professional</span><b>{KAI_LIMITS.professional}</b></div><div><span>Business</span><b>{KAI_LIMITS.business}</b></div></div>
      <Link className="fd-kai-plan-link fd-kai-blue" href="/upgrade">Compare plans <ArrowRight size={16}/></Link>
      <small>Introductory signature requests are separate from AI document credits. After the free sending allowance, an active subscription is required.</small>
    </aside>
   </div>
 </div>;
}
