import {useEffect,useState} from "react";
import {useAuth} from "@/_core/hooks/useAuth";
import {trpc} from "@/lib/trpc";
import {Button} from "@/components/ui/button";
import {Textarea} from "@/components/ui/textarea";
import {ArrowRight, CircleAlert, Crown, FileText, Send, Sparkles} from "lucide-react";
import {Link} from "wouter";
import {KAI_FREE_LIMIT,KAI_LIMITS} from "../../../shared/plans";
import "./kai-redesign.css";

type Mode="draft"|"review"|"help";
type Message={role:"user"|"assistant";content:string};
export default function KaiPage(){
 const {user}=useAuth();
 const initialMode=()=>{const value=new URLSearchParams(window.location.search).get("mode");return value==="review"||value==="help"?value:"draft";};
 const [mode,setMode]=useState<Mode>(initialMode);
 const [messages,setMessages]=useState<Message[]>([]);
 const [input,setInput]=useState("");
 useEffect(()=>{try{const raw=sessionStorage.getItem("flowdocs_kai_prompt");sessionStorage.removeItem("flowdocs_kai_prompt");if(!raw)return;const draft=JSON.parse(raw);if(draft.userId===user?.id&&typeof draft.value==="string"&&["draft","review","help"].includes(draft.mode)){setMode(draft.mode);setInput(draft.value.slice(0,12000));}}catch{}},[user?.id]);
 const available=trpc.kai.available.useQuery(undefined,{retry:false});
 const chat=trpc.kai.chat.useMutation();
 const allowance=available.data;
 const remaining=allowance?Math.max(0,allowance.limit-allowance.used):0;
 const ready=available.isSuccess&&allowance?.configured&&remaining>0;
 const locked=available.isSuccess&&allowance?.configured&&remaining===0;
 const send=async()=>{
   if(!ready||!input.trim()||chat.isPending)return;
   const next:Message[]=[...messages,{role:"user",content:input.trim()}];
   while(next.length>12||next.reduce((n,m)=>n+m.content.length,0)>48000)next.shift();
   try{const result=await chat.mutateAsync({mode,messages:next});setMessages([...next,{role:"assistant",content:result.reply}]);setInput("");}
   catch{/* The visible mutation error explains the failure; the draft stays intact. */}
   finally{void available.refetch();}
 };
 return <div className="fd-kai-page">
   <header className="fd-kai-page-hero"><div><span className="fd-kai-eyebrow"><Sparkles size={15}/> YOUR AI DOCUMENT ASSISTANT</span><h1>Meet <em>Kai.</em></h1><p>Draft, review and understand agreements with a little help from AI.</p></div><img src="/kai-dashboard.webp" alt="" aria-hidden="true"/></header>
   <div className="fd-kai-page-grid">
    <section className="fd-kai-chat-card">
      <div className="fd-kai-chat-title"><h2>How can I help?</h2><div className="fd-kai-modes">{(["draft","review","help"] as const).map(m=><Button key={m} variant={mode===m?"default":"outline"} disabled={chat.isPending} onClick={()=>{setMode(m);setMessages([]);setInput("");chat.reset();}}>{m==="draft"?"Create agreement":m==="review"?"Review contract":"Ask Kai"}</Button>)}</div></div>
      {available.isPending?<div className="fd-kai-notice" role="status">Checking your AI allowance…</div>:available.isError?<div className="fd-kai-notice fd-kai-warning" role="alert"><CircleAlert size={20}/><div><strong>Unable to check your allowance</strong><p>Try again before sending a request.</p><button onClick={()=>available.refetch()}>Retry</button></div></div>:!allowance?.configured?<div className="fd-kai-notice fd-kai-warning" role="status"><CircleAlert size={20}/><div><strong>Kai is temporarily unavailable</strong><p>The AI service is not configured. Your document workspace is still available.</p></div></div>:locked?<div className="fd-kai-notice fd-kai-warning" role="status"><Crown size={22}/><div><strong>{allowance.limit?"You've used all your AI requests":"AI allowance required"}</strong><p>{allowance.limit?"Your monthly allowance is used up. Upgrade or wait for the next UTC calendar month.":"Choose an active subscription to unlock AI requests."} Document drafting and signing workflows remain available according to your plan.</p><Link className="fd-kai-plan-link" href="/upgrade">View plans <ArrowRight size={15}/></Link></div></div>:<div className="fd-kai-notice"><Sparkles size={20}/><div><strong>{allowance.tier==="free"?"Your free AI allowance is active":"Your AI allowance is active"}</strong><p>{remaining} of {allowance.limit} requests remaining this month. Each successful AI response uses one request.</p></div></div>}
      <section aria-live="polite" className="fd-kai-messages">{messages.map((m,i)=><article key={i} className={"fd-kai-message "+(m.role==="user"?"fd-kai-user":"fd-kai-assistant")}><strong>{m.role==="user"?"You":"Kai"}</strong><p>{m.content}</p></article>)}{chat.isPending&&<article className="fd-kai-message fd-kai-assistant" role="status"><strong>Kai</strong><p>Thinking about your request…</p></article>}{messages.length===0&&!chat.isPending&&<div className="fd-kai-welcome"><FileText size={30}/><strong>{mode==="draft"?"Let's draft your next agreement.":mode==="review"?"Let's review your agreement.":"What would you like to know?"}</strong><p>{mode==="draft"?"Tell me what you need, who is involved, and the key terms.":mode==="review"?"Paste the agreement text and describe what you want to understand.":"Ask about a document or an agreement."}</p></div>}</section>
      <form onSubmit={e=>{e.preventDefault();void send();}} className="fd-kai-composer">
        <label htmlFor="kai-message">Your message</label><Textarea id="kai-message" aria-label="Message Kai" value={input} maxLength={12000} disabled={chat.isPending} onChange={e=>setInput(e.target.value)} placeholder={mode==="review"?"Paste contract text for review and summary…":"Describe your agreement or ask a question…"} rows={5}/>
        <p className="fd-kai-disclaimer">Text you submit is processed by OpenAI. Remove unnecessary confidential or personal information. Drafts and reviews require human verification.</p>
        <div className="fd-kai-submit-row">{locked?<Link className="fd-kai-plan-link fd-kai-blue" href="/upgrade">Get more AI requests <ArrowRight size={16}/></Link>:<Button type="submit" disabled={!ready||!input.trim()||chat.isPending} className="fd-kai-send">{chat.isPending?"Kai is working…":available.isPending?"Checking allowance…":!ready?"Kai unavailable": "Send to Kai"} <Send size={16}/></Button>}<span>{input.length.toLocaleString()} / 12,000</span></div>
        {chat.error&&<p role="alert" className="fd-kai-notice fd-kai-warning">{chat.error.message}</p>}
      </form>
    </section>
    <aside className="fd-kai-allowance-card"><div className="fd-kai-card-head"><Crown size={21}/><h2>AI allowance</h2></div><p className="fd-kai-plan-type">{allowance?.tier==="free"?"Free workspace":allowance?.tier==="paid"?"Paid subscription":allowance?.tier==="owner"?"Owner testing access":"Your workspace"}</p><div className="fd-kai-remaining"><strong>{available.isSuccess?remaining:"—"}</strong><span>requests remaining</span></div>{allowance&&allowance.limit>0&&<><div className="fd-kai-progress" role="progressbar" aria-label="AI requests used" aria-valuenow={Math.min(allowance.used,allowance.limit)} aria-valuemin={0} aria-valuemax={allowance.limit}><span style={{width:Math.min(100,allowance.used/allowance.limit*100)+"%"}}/></div><p>{allowance.used} used / {allowance.limit} monthly requests</p></>}
      <p>Each successful AI response uses one request. Your allowance resets at the start of each calendar month (UTC).</p>
      <div className="fd-kai-package-list"><strong>AI requests per month</strong><div><span>Free trial (verified Google account)</span><b>{KAI_FREE_LIMIT}</b></div><div><span>Starter</span><b>{KAI_LIMITS.starter}</b></div><div><span>Professional</span><b>{KAI_LIMITS.professional}</b></div><div><span>Business</span><b>{KAI_LIMITS.business}</b></div></div>
      <Link className="fd-kai-plan-link fd-kai-blue" href="/upgrade">Compare plans <ArrowRight size={16}/></Link>
      <small>Subscriptions are required to send documents for signature. AI allowance is separate from document-sending limits.</small>
    </aside>
   </div>
 </div>;
}
