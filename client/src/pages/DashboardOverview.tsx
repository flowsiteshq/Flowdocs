import { KaiResumeCard } from "@/components/KaiResumeCard";
import { latestKaiResume } from "@/lib/kaiResume";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { documentFilterPath, type DocumentFilter } from "../../../shared/documentFilters";
import { ArrowRight, ArrowUpRight, BarChart3, CheckCircle2, Clock3, Crown, FileText, FilePenLine, LayoutGrid, PenLine, Send, Sparkles, UploadCloud, Zap } from "lucide-react";
import { FLOWDOCS_PLANS } from "../../../shared/plans";
import { dashboardStats } from "../../../shared/dashboardStats";
import { statusLabel } from "../../../shared/flowdocs";
import { toast } from "sonner";
import "./dashboard-redesign.css";

type KaiMode="draft"|"review"|"help";
export default function DashboardOverview(){
 const {user}=useAuth();
 const [,navigate]=useLocation();
 const [prompt,setPrompt]=useState("");
 const documents=trpc.documents.list.useQuery();
 const subscription=trpc.subscriptions.status.useQuery(undefined,{retry:false});
 const owner=trpc.subscriptions.ownerTest.useQuery();
 const kai=trpc.kai.available.useQuery(undefined,{retry:false});
 const utils=trpc.useUtils();
 const create=trpc.documents.create.useMutation({onSuccess:doc=>{void utils.documents.list.invalidate();if(doc)navigate('/prepare/'+doc.id);},onError:()=>toast.error("Unable to create a draft. Please try again.")});
 const portal=trpc.subscriptions.portal.useMutation({onSuccess:({url})=>window.location.assign(url),onError:()=>toast.error("Unable to open billing portal.")});
 const resume=user?latestKaiResume(user.id):null;
 const stats=dashboardStats(documents.data??[]);
 const countsReady=documents.isSuccess;
 const firstName=user?.name?.trim().split(/\s+/)[0];
 const hour=new Date().getHours();
 const greeting=hour<12?"Good morning":hour<18?"Good afternoon":"Good evening";
 const plan=subscription.data?.active&&subscription.data.planId?FLOWDOCS_PLANS[subscription.data.planId]:null;
 const usage=subscription.data?.usage;
 const openKai=(mode:KaiMode,value="")=>{
   // Pass only user-entered drafts in transient session storage, never in URL or logs.
   try { if(value)sessionStorage.setItem("flowdocs_kai_prompt",JSON.stringify({userId:user?.id,mode,value}));
   else sessionStorage.removeItem("flowdocs_kai_prompt"); } catch { toast.error("Unable to transfer your draft. You can enter it in Kai."); }
   navigate("/kai?mode="+mode);
 };
 const newDraft=()=>create.mutate({title:"Untitled FlowDocs agreement"});
 const planLabel=owner.data?"Owner workspace":subscription.isPending||owner.isPending?"Checking plan…":subscription.isError?"Plan unavailable":plan?.name??(subscription.data?.active?"Active subscription":"Free workspace");
 const cards: {label:string;value:number;description:string;Icon:typeof Clock3;tone:string;filter:DocumentFilter}[]=[{filter:"pending",label:"Pending signatures",value:stats.pending,description:"Awaiting action",Icon:Clock3,tone:"amber"},{filter:"completed",label:"Completed",value:stats.completed,description:"Signed documents",Icon:CheckCircle2,tone:"green"},{filter:"draft",label:"Drafts",value:stats.drafts,description:"In progress",Icon:FilePenLine,tone:"blue"}];
 const actions=[{label:"Create with Kai",description:"Draft a custom agreement",Icon:Sparkles,tone:"blue",click:()=>openKai("draft")},{label:"Upload document",description:"Add a PDF to prepare",Icon:UploadCloud,tone:"violet",click:newDraft},{label:"Request signature",description:"Prepare & send an agreement",Icon:PenLine,tone:"green",click:()=>navigate("/start")},{label:"Browse templates",description:"Reuse your saved layouts",Icon:LayoutGrid,tone:"orange",click:()=>navigate("/templates")}];
 return <div className="fd-dashboard">
  <section className="fd-dashboard-hero">
   <div className="fd-dash-waves" aria-hidden="true"><svg viewBox="0 0 1100 220" preserveAspectRatio="none"><path d="M0 125C270-45 420 220 660 84S1000-15 1100 68V220H0Z" fill="#0b4fc0" opacity=".28"/><path d="M0 155C270 10 410 235 640 113S950-60 1100 108" stroke="#1476f8" strokeWidth="2" fill="none"/><path d="M0 190C230 80 450 240 710 125S1010 20 1100 140" stroke="#3dd9ff" strokeWidth="2" fill="none" opacity=".6"/></svg></div>
   <div className="fd-dash-greeting"><p>{greeting}{firstName?",":""}</p><h1>{firstName?firstName+".":"Your workspace"}</h1><span>Let's make your next agreement happen.</span></div>
   <div className="fd-kai-banner">
    <div className="fd-kai-robot" aria-hidden="true"><img src="/kai-dashboard.webp" alt="" /></div>
    <div className="fd-kai-main"><div className="fd-kai-title"><Sparkles size={25}/><div><h2>Meet <em>Kai</em>,</h2><strong>your AI document assistant.</strong></div></div><p>From a simple idea to a professional draft, ready for your review.</p>
      <form className="fd-kai-prompt" onSubmit={e=>{e.preventDefault();openKai("draft",prompt.trim());}}><label htmlFor="dash-kai-input" className="sr-only">What would you like to create today?</label><input id="dash-kai-input" value={prompt} onChange={e=>setPrompt(e.target.value)} maxLength={12000} placeholder="What would you like to create today?"/><button type="submit" aria-label="Open prompt in Kai"><Send size={20}/></button></form>
      <div className="fd-kai-chips">{[{label:"Draft a contract",mode:"draft",text:"Help me draft a contract."},{label:"Review an agreement",mode:"review",text:""},{label:"Create an NDA",mode:"draft",text:"Help me draft a non-disclosure agreement."},{label:"Summarize a document",mode:"review",text:"Please summarize the following document:\n"}].map(a=><button key={a.label} type="button" onClick={()=>openKai(a.mode as KaiMode,a.text)}><FileText size={14}/>{a.label}</button>)}</div>
    </div>
    <div className="fd-kai-doc" aria-hidden="true"><div className="fd-kai-paper"><span className="fd-doc-brand"><i/><i/><i/> FlowDocs</span><strong>Service<br/>Agreement</strong><div className="fd-paper-rules"><i/><i/><i/><i/></div><div className="fd-paper-sign"><svg viewBox="0 0 110 40"><path d="M3 26Q25 33 31 7T24 25Q13 43 49 20T58 23Q72 9 76 23T104 20M28 34L104 30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg><CheckCircle2 size={26}/></div><small>Illustrative agreement</small></div></div>
   </div>
  </section>
  <div className="fd-dash-body">
   <div className="fd-dash-primary">
    {resume&&<KaiResumeCard documentId={resume.documentId} hasSaved={true}/>}
    <section className="fd-dash-metrics" aria-label="Document statistics">{cards.map(({label,value,description,Icon,tone,filter})=><Link href={documentFilterPath(filter)} className="fd-dash-card fd-dash-metric" key={label}><span className={"fd-dash-icon fd-tone-"+tone}><Icon size={24}/></span><div><span>{label}</span><strong>{countsReady?value:"—"}</strong><small>{countsReady?description:documents.isError?"Unavailable":"Loading…"}</small></div><ArrowUpRight size={15} className="fd-metric-arrow" aria-hidden="true"/></Link>)}</section>
    <section aria-labelledby="quick-actions"><h2 id="quick-actions" className="fd-dash-heading"><Zap size={21}/>Quick actions</h2><div className="fd-dash-actions">{actions.map(({label,description,Icon,tone,click})=><button key={label} className={"fd-quick-action fd-tone-"+tone} onClick={click} disabled={label==="Upload document"&&create.isPending}><Icon size={24}/><strong>{label}</strong><span>{description}</span><ArrowUpRight size={16} className="fd-action-arrow"/></button>)}</div></section>
    <section className="fd-dash-card fd-recent"><div className="fd-dash-card-head"><h2><FileText size={20}/>Recent documents</h2><button onClick={()=>navigate("/documents")}>View all <ArrowRight size={16}/></button></div>
    {documents.isPending?<p className="fd-dash-empty" role="status">Loading documents…</p>:documents.isError?<p className="fd-dash-empty" role="alert">Documents could not be loaded. <button onClick={()=>documents.refetch()}>Retry</button></p>:documents.data?.length?<div className="fd-dash-recent-list">{documents.data.slice(0,5).map(d=><button key={d.id} onClick={()=>navigate("/documents/"+d.id)}><span className="fd-dash-icon fd-tone-blue"><FileText size={18}/></span><span className="fd-recent-title"><strong>{d.title}</strong><small>Updated {new Date(d.updatedAt).toLocaleDateString()}</small></span><span className={"fd-status-label status-"+d.status}>{statusLabel(d.status)}</span><ArrowRight size={16}/></button>)}</div>:<div className="fd-dash-empty"><FileText size={37}/><strong>Your next great agreement starts here.</strong><p>Create, upload, or prepare a document with Kai.</p><button className="fd-dash-blue-button" onClick={()=>openKai("draft")}><Sparkles size={16}/>Create with Kai</button></div>}
    </section>
   </div>
   <aside className="fd-dash-aside">
    <section className="fd-dash-card fd-plan-widget"><div className="fd-dash-card-head"><h2><Crown size={20}/>Your plan</h2>{subscription.data?.active&&!owner.data&&<span className="fd-active-tag">Active</span>}</div><h3>{planLabel}</h3><p>{owner.data?"Owner testing access":plan?plan.documents+" documents / month":subscription.data?.active?"Your subscription is active.":"Explore FlowDocs before subscribing."}</p>
     {usage&&!owner.data&&<><div className="fd-usage-bar"><span style={{width:Math.min(100,usage.sent/usage.limit*100)+"%"}}/></div><small>{usage.sent} of {usage.limit} documents sent this month</small></>}
     <button className="fd-dash-outline-button" disabled={portal.isPending} onClick={()=>subscription.data?.active?portal.mutate():navigate("/upgrade")}>{subscription.data?.active?"Manage subscription":"View plans"}<ArrowRight size={15}/></button>
    </section>
    <section className="fd-dash-card fd-usage-widget"><div className="fd-dash-card-head"><h2><BarChart3 size={20}/>Usage</h2><small>This month · UTC</small></div>{[{label:"Documents created",value:countsReady?stats.createdThisMonth:"—",Icon:FileText},{label:"Documents sent",value:countsReady?stats.sentThisMonth:"—",Icon:PenLine},{label:"Recipient signatures",value:countsReady?stats.signedThisMonth:"—",Icon:CheckCircle2},{label:"AI document credits used",value:kai.isSuccess?kai.data.used:"—",Icon:Sparkles}].map(({label,value,Icon})=><div className="fd-usage-row" key={label}><Icon size={18}/><span>{label}</span><strong>{value}</strong></div>)}
     {kai.isSuccess&&<p className="fd-kai-limit">{kai.data.limit?Math.max(0,kai.data.limit-kai.data.used)+" "+(kai.data.tier==="free"?"free ":"")+"AI document credits remaining this month": "AI access requires an active plan."}</p>}
    </section>
   </aside>
  </div>
 </div>;
}
