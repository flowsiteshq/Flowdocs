import { workspaceDraftScope } from "@/lib/workspaceSelection";
import { useOptionalKaiConcierge, useKaiConcierge } from "./KaiConciergeProvider";
import {useEffect,useRef,useState} from "react";
import {ArrowRight,FileText,Sparkles,UsersRound,MessageCircle,CheckCircle2} from "lucide-react";
import {trpc} from "@/lib/trpc";
import {STUDIO_TEMPLATES} from "../../../shared/studioTemplates";
import {appendKaiNotes,templateQuestions} from "../../../shared/studioTemplateFill";
import {kaiStudioResultSchema,type KaiStudioResult,type KaiStudioTemplate,type KaiStudioDocument} from "../../../shared/kaiStudio";
import {stateName,agreementResearchName,type JurisdictionResearchResult,type StateCode} from "../../../shared/jurisdictionReview";
import {useAuth} from "@/_core/hooks/useAuth";
import {toast} from "sonner";
import "./kai-studio-composer.css";

type Message={role:"user"|"assistant";content:string};
type Job={id:string;prompt:string;intent:"smart"|"custom";messages:Message[];result:KaiStudioResult|null;started:number;state?:StateCode;stateReview?:JurisdictionResearchResult|null;stateReviewUnavailable?:boolean};
const emptyJob=():Job=>({id:"",prompt:"",intent:"smart",messages:[],result:null,started:0});
function readJob(key:string):Job{
 try{
  const raw=JSON.parse(sessionStorage.getItem(key)||"null");
  if(raw&&typeof raw.id==="string"&&typeof raw.prompt==="string"&&Array.isArray(raw.messages)&&["smart","custom"].includes(raw.intent)&&Number.isFinite(raw.started)){
   return {...raw,result:raw.result? kaiStudioResultSchema.parse(raw.result):null};
  }
 }catch{}
 return emptyJob();
}
export function recoverKaiNotes(userId:number|string,draftId:number|undefined,title:string,templateId:string):string[]{
 // Match the account, title AND template, and expose the notes for explicit review;
 // never silently attach a previous prompt to another agreement.
 for(const id of [draftId??"new","new"]){
  const job=readJob("flowdocs_studio_kai_v1:"+String(userId)+":"+id);
  if(job.result?.kind==="template"&&job.result.templateId===templateId&&job.result.title.trim()===title.trim()){
   return appendKaiNotes(undefined,[job.prompt,...job.messages.filter(m=>m.role==="user").map(m=>m.content)]);
  }
 }
 return [];
}
type ComposerProps={waiver?:boolean;draftId?:number;disabled:boolean;jurisdictionState?:StateCode;onApply:(plan:KaiStudioTemplate|KaiStudioDocument,notes:string[])=>void};
export default function KaiStudioComposer(props:ComposerProps){
 const concierge=useOptionalKaiConcierge();
 return concierge&&!props.waiver?<SharedConciergeComposer disabled={props.disabled} jurisdictionState={props.jurisdictionState}/>:<LegacyKaiStudioComposer {...props}/>;
}
function SharedConciergeComposer({disabled,jurisdictionState}:{disabled:boolean;jurisdictionState?:StateCode}){
 const kai=useKaiConcierge();
 const notes=kai.session?.messages.filter(message=>message.role==="user")??[];
 return <section className="fd-studio-card fd-kai-create">
  <div className="fd-kai-create-top"><div className="fd-kai-create-icon"><Sparkles size={23}/></div><div><span>YOUR DOCUMENT CONCIERGE</span><h2>Create with Kai</h2><p>Keep the same conversation from your first notes to a designed document and signature fields.</p></div><div className="fd-kai-create-credits">{kai.session?.creditUsed?"Credit already covered":"One document · one credit"}</div></div>
  {!!notes.length&&<div className="fd-kai-create-result"><strong>Your earlier details are here.</strong><p>{kai.session?.title||"Continue the document you’ve been discussing with Kai."}</p><details><summary>Review your {notes.length} saved {notes.length===1?"message":"messages"}</summary>{notes.map((message,index)=><p key={index} style={{whiteSpace:"pre-wrap"}}>{message.content}</p>)}</details></div>}
  <div className="fd-kai-create-entry"><label htmlFor="fd-kai-studio-prompt">What should Kai do next?</label><textarea id="fd-kai-studio-prompt" aria-label="What should Kai do next?" value={kai.input} disabled={disabled||kai.loading} onChange={event=>kai.setInput(event.target.value)} maxLength={12000} rows={3} placeholder="Describe the document, add a missing detail, or ask for a change…"/>
   <div className="fd-kai-create-actions"><p>Kai saves your details, applies your workspace branding, and opens the correct draft. Revisions and preparation stay with the same credit.</p><button className="fd-kai-create-button" disabled={disabled||kai.loading||kai.busy||!kai.input.trim()} onClick={()=>{kai.open();void kai.submit(undefined,{jurisdictionState});}}><Sparkles size={17}/>{kai.busy?"Kai is working…":"Continue with Kai"}</button></div>
   {kai.error&&<div className="fd-kai-create-error" role="alert">{kai.error} <button disabled={kai.busy} onClick={()=>void kai.retry()}>Retry saved request</button></div>}
   <button className="fd-kai-create-recover" type="button" onClick={()=>kai.open({voice:true})}>Talk through it with Kai <ArrowRight size={15}/></button>
  </div>
 </section>;
}
function LegacyKaiStudioComposer({waiver=false,draftId,disabled,jurisdictionState,onApply}:ComposerProps){
 const {user}=useAuth();
 const storageKey=(waiver?"flowdocs_waiver_kai_v1:":"flowdocs_studio_kai_v1:")+String(user ? workspaceDraftScope(user) : "none")+":"+(draftId??"new");
 const [job,setJob]=useState<Job>(()=>readJob(storageKey));
 const [prompt,setPrompt]=useState(job.prompt),[answers,setAnswers]=useState<string[]>([]);
 const [now,setNow]=useState(Date.now()),[error,setError]=useState("");
 const keyRef=useRef(storageKey);
 useEffect(()=>{if(keyRef.current!==storageKey){keyRef.current=storageKey;const next=readJob(storageKey);setJob(next);setPrompt(next.prompt);setAnswers([]);setError("");}},[storageKey]);
 const persist=(next:Job)=>{setJob(next);try{if(user?.id)sessionStorage.setItem(storageKey,JSON.stringify(next));}catch{}};
 const available=trpc.kai.available.useQuery(undefined,{retry:false});
 const chat=trpc.kai.chat.useMutation();
 const utils=trpc.useUtils();
 const remaining=available.data?Math.max(0,available.data.limit-available.data.used):0;
 const sameState=job.state===jurisdictionState;
 const cooldown=Math.max(0,Math.ceil((job.started+2000-now)/1000));
 const canRequest=!!available.data?.configured&&available.data.limit>0&&!disabled&&!chat.isPending;
 const ready=canRequest&&remaining>0;
 useEffect(()=>{if(!cooldown)return;const timer=window.setInterval(()=>setNow(Date.now()),400);return()=>window.clearInterval(timer)},[cooldown]);
 const request=async(intent:"smart"|"custom",followup=false,retry=false)=>{
  if(!(retry?canRequest:ready)||cooldown||!(retry||followup?job.prompt:prompt).trim())return;
  setError("");setNow(Date.now());
  const message=followup&&job.result?.kind==="clarification"?job.result.questions.map((q,i)=>q+"\nAnswer: "+(answers[i]||"Not provided")).join("\n\n"):prompt.trim();
  if((followup||retry)&&!sameState)return;
  const keep=sameState&&(followup||retry||intent==="custom"&&job.result?.kind==="template"&&job.prompt===prompt.trim());
  const messages:Message[]=retry?job.messages:followup?[...job.messages,{role:"assistant",content:job.result?.kind==="clarification"?job.result.reply+"\n"+job.result.questions.join("\n"):""},{role:"user",content:message}]:[{role:"user",content:(waiver?"Draft reusable participation waiver text for a digital form. Signatures and participant details are collected separately. ":"")+prompt.trim()}];
  while(messages.length>12||messages.reduce((s,m)=>s+m.content.length,0)>48000)messages.shift();
  const next:Job={id:keep&&job.id?job.id:crypto.randomUUID(),prompt:(retry||followup?job.prompt:prompt.trim()),intent,messages,result:null,started:Date.now(),state:jurisdictionState};
  persist(next);setAnswers([]);
  try{
   const result=await chat.mutateAsync({mode:"draft",workflowId:next.id,action:"generate",studioIntent:intent,jurisdictionState,messages});
   const plan=result.studioResult??(result.completed?{kind:"document" as const,title:"Custom agreement",reason:"Recovered the completed Kai draft.",reply:result.reply,signers:[{role:"Signer",fields:["signature" as const]}]}:null);
   if(!plan)throw Error("Kai did not return a document recommendation.");
   persist({...next,result:plan,stateReview:result.stateReview,stateReviewUnavailable:result.stateReviewUnavailable});setNow(Date.now());
   if(result.charged)toast.success("Custom draft completed · 1 AI document credit used");
  }catch(e){setError(e instanceof Error?e.message:"Kai could not complete this request.");}
  finally{void utils.kai.available.invalidate();void utils.kai.workflow.invalidate({workflowId:next.id});setNow(Date.now());}
 };
 const result=sameState?job.result:null;
 const template=result?.kind==="template"?STUDIO_TEMPLATES.find(t=>t.id===result.templateId):undefined;
 return <section className="fd-studio-card fd-kai-create">
  <div className="fd-kai-create-top"><div className="fd-kai-create-icon"><Sparkles size={23}/></div><div><span>SMART DOCUMENT CREATION</span><h2>Create with Kai AI</h2><p>{waiver?"Describe your venue, location, activities, risks and who will sign. Review the draft before publishing.": "Describe your situation. Kai recommends a full guided agreement and fills known terms, or drafts a custom agreement tailored to your needs."}</p></div><div className="fd-kai-create-credits">{available.isLoading?"Checking credits…":available.isError?"Credits unavailable":available.data?.configured?`${remaining} AI credits left`:"Kai unavailable"}</div></div>
  <div className="fd-kai-create-entry"><label htmlFor="fd-kai-studio-prompt">{waiver?"What should your waiver cover?":"What agreement do you need?"}</label><textarea id="fd-kai-studio-prompt" value={prompt} disabled={disabled||chat.isPending} onChange={e=>{setPrompt(e.target.value);setError("");}} maxLength={waiver?11500:12000} rows={3} placeholder={waiver?"Example: Parents signing for children in a Houston karate class that includes supervised sparring.":"e.g. I'm building a website for a customer for $499 and $49/month hosting. Delivery is in 14 business days."}/>
   <div className="fd-kai-create-actions"><p>Matching a template or asking a question uses no document credit. A completed custom draft uses one. Your prompt is processed by OpenAI; avoid unnecessary confidential data.</p><button className="fd-kai-create-button" disabled={!ready||!prompt.trim()||!!cooldown} onClick={()=>void request(waiver?"custom":"smart")}><Sparkles size={17}/>{chat.isPending?"Kai is preparing…":cooldown?`Try again in ${cooldown}s`:"Create with Kai"}</button></div>
   {error&&<div className="fd-kai-create-error" role="alert">{error} {sameState&&job.id&&!result&&<button disabled={!canRequest||!!cooldown} onClick={()=>void request(job.intent,false,true)}>Retry same request</button>} {waiver?<p>You can also enter your approved waiver text in the editor below.</p>:<a href="/create">Use an instant starter</a>}</div>}
   {!chat.isPending&&sameState&&job.id&&!result&&!error&&<button className="fd-kai-create-recover" disabled={!canRequest||!!cooldown} onClick={()=>void request(job.intent,false,true)}>Resume last request</button>}
  </div>
  {sameState&&job.stateReview&&<details className="fd-kai-create-result"><summary>Official-source review · {stateName(job.stateReview.state)} · {agreementResearchName(job.stateReview)}</summary><p style={{whiteSpace:"pre-wrap"}}>{job.stateReview.summary}</p>{job.stateReview.sources.map(s=><p key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title} ↗</a></p>)}<small>Retrieved {new Date(job.stateReview.researchedAt).toLocaleString()}. Confirm applicability before use.</small></details>}
  {sameState&&job.stateReviewUnavailable&&<p role="alert" className="fd-kai-create-error">Current official-source research was unavailable. Retry with this state or clear the state selector for a general draft.</p>}
  {result?.kind==="clarification"&&<div className="fd-kai-create-result"><div className="fd-kai-result-title"><MessageCircle size={20}/><div><h3>A few details first</h3><p>{result.reply}</p></div></div><div className="fd-kai-question-list">{result.questions.map((q,i)=><label key={i}>{q}<input value={answers[i]??""} maxLength={1000} onChange={e=>setAnswers(a=>{const n=[...a];n[i]=e.target.value;return n})} placeholder="Enter the details"/></label>)}</div><button className="fd-kai-create-button" disabled={!ready||!!cooldown||!answers.some(a=>a?.trim())} onClick={()=>void request(job.intent,true)}>{cooldown?`Continue in ${cooldown}s`:"Continue with answers"} <ArrowRight size={16}/></button></div>}
  {(result?.kind==="template"||result?.kind==="document")&&<div className="fd-kai-create-result"><div className="fd-kai-result-title"><FileText size={23}/><div><span className="fd-kai-result-badge">{result.kind==="template"?"MATCHING GUIDED AGREEMENT":"CUSTOM AGREEMENT DRAFT"}</span><h3>{result.title}</h3><p>{result.reason}</p></div></div>
    {result.kind==="template"&&template&&<><div className="fd-kai-template-summary"><strong>{template.title}</strong><span>{Object.keys(result.answers).length} extracted section(s)</span></div><div className="fd-kai-result-answers">{templateQuestions(template.id).filter(q=>result.answers[q.key]).map(q=><div key={q.key}><strong>{q.label}</strong><p>{result.answers[q.key]}</p></div>)}</div>{result.partialAnswers&&Object.entries(result.partialAnswers).map(([key,entry])=><div key={key} className="fd-kai-missing"><strong>{templateQuestions(template.id).find(q=>q.key===key)?.label??"Known detail"}</strong><p>{entry.text}</p><small>{entry.question}</small></div>)}{result.questions.length>0&&<div className="fd-kai-missing"><strong>Details to review or provide</strong><ul>{result.questions.map((q,i)=><li key={i}>{q}</li>)}</ul></div>}</>}
    {job.prompt!==prompt.trim()&&<p>Result from your previous prompt. Generate again to analyze your new description.</p>}{result.kind==="document"&&<div className="fd-kai-custom-preview"><p>{result.reply}</p></div>}
    <div className="fd-kai-suggested"><strong><UsersRound size={17}/> Suggested signers ({result.signers.length})</strong><div>{result.signers.map((s,i)=><span key={i}><b>{i+1}. {s.role}</b><small>{s.fields.join(" · ")||"Review fields in design"}</small></span>)}</div></div>
    <div className="fd-kai-result-actions"><button className="fd-kai-create-button" disabled={disabled||chat.isPending} onClick={()=>onApply(result,appendKaiNotes(undefined,[job.prompt,...job.messages.filter(m=>m.role==="user").map(m=>m.content)]))}>{result.kind==="template"?"Use full template & populate":waiver?"Use waiver draft":"Use custom draft"} <ArrowRight size={16}/></button>{result.kind==="template"&&<button className="fd-kai-custom-button" disabled={!ready||!!cooldown} onClick={()=>void request("custom")}>Create custom instead · 1 credit</button>}</div><p className="fd-kai-review-note"><CheckCircle2 size={15}/> Review the extracted facts, wording and signer suggestions before designing or sending. Kai does not provide legal advice.</p>
  </div>}
 </section>;
}
