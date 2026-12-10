import { useState } from "react";
import { ArrowRight, BookOpen, CheckCircle2, ChevronDown, Clock3, CreditCard, FileText, HelpCircle, LockKeyhole, Mail, Search, Sparkles, X, Zap } from "lucide-react";
import { MarketingHeader, MarketingFooter } from "./LandingPage";
import { filterGuides, resourceCategories, resourceGuides, type ResourceCategory } from "./resourceGuides";
import "./resources-center.css";

const categoryIcons = {"Getting started":Zap,"Documents & signing":FileText,"Kai AI":Sparkles,"Billing & account":CreditCard,"Security & privacy":LockKeyhole};
const faqs = [
 ["Do I need to pay just to sign in?","No. You can explore the workspace without creating a paid subscription. Paid sending requires an active eligible plan; Kai availability depends on your allowance."],
 ["Why can't I send my document?","Check that you've uploaded a PDF, added the required fields and recipients, assigned fields correctly, and have an active eligible subscription with remaining document allowance."],
 ["Why isn't Kai responding?","Check the request allowance displayed on the Kai page. If you've reached your limit, wait until the next calendar month or compare plans. If allowance remains, try again after the cooldown or contact support."],
 ["Can a recipient sign without buying a subscription?","An invited recipient can open their private signing link and complete the assigned fields without purchasing their own paid subscription."],
 ["How do I change or cancel my subscription?","Open Billing and select Manage subscription when available. Review the available controls and effective dates; contact support if you cannot access the portal."]
];
export default function ResourcesPage(){
 const [query,setQuery]=useState("");
 const [category,setCategory]=useState<ResourceCategory>("All guides");
 const [open,setOpen]=useState<string|null>(null);
 const guides=filterGuides(query,category);
 const changeCategory=(value:ResourceCategory)=>{setCategory(value);setOpen(null)};
 const showAll=()=>{setQuery("");changeCategory("All guides")};
 return <div className="fd-home fd-resource-center"><MarketingHeader/>
  <main className="fd-resource-main">
   <section className="fd-resource-hero">
    <div className="fd-resource-copy"><span className="fd-kicker"><span/> FLOWDOCS RESOURCE CENTER</span><h1>Good work starts<br/>with good guidance.</h1><p>Everything you need to create, send, sign and manage agreements with confidence.</p>
    <div className="fd-resource-search"><Search size={21}/><input aria-label="Search help guides" placeholder="Search guides, e.g. signing or billing" value={query} onChange={e=>{setQuery(e.target.value);setOpen(null)}}/>{query&&<button aria-label="Clear search" onClick={()=>setQuery("")}><X size={19}/></button>}</div>
    <div className="fd-resource-suggestions"><span>Popular:</span>{["signature","Kai","cancel"].map(term=><button key={term} onClick={()=>{setCategory("All guides");setQuery(term);setOpen(null)}}>{term}</button>)}</div></div>
    <div className="fd-resource-illustration" aria-hidden="true"><div className="fd-resource-paper"><span><FileText size={23}/> YOUR FIRST AGREEMENT</span><strong>From draft to signed.</strong><i/><i/><i/><div className="fd-resource-mini-steps">{["Prepare document","Invite recipients","Collect signatures"].map((s,i)=><div key={s}><CheckCircle2 size={19}/><span>{s}</span><small>0{i+1}</small></div>)}</div></div><div className="fd-resource-float"><Sparkles size={23}/><div><strong>Meet Kai AI</strong><small>Draft smarter. Review faster.</small></div></div></div>
   </section>
   <section className="fd-resource-topics" aria-label="Help categories">
    {resourceCategories.slice(1).map(c=>{const Icon=categoryIcons[c as keyof typeof categoryIcons];return <button key={c} aria-pressed={category===c} onClick={()=>{changeCategory(c);setQuery("")}}><span className="fd-resource-icon"><Icon size={24}/></span><strong>{c}</strong><small>{resourceGuides.filter(g=>g.category===c).length} guides</small><ArrowRight size={17}/></button>})}
   </section>
   <section id="guides" className="fd-resource-library">
    <div className="fd-resource-heading"><div><span className="fd-kicker"><span/> THE KNOWLEDGE BASE</span><h2>Explore our guides</h2><p>Practical answers, one step at a time.</p></div><span className="fd-resource-count" role="status" aria-live="polite">{guides.length} {guides.length===1?"guide":"guides"}</span></div>
    <div className="fd-resource-filters" aria-label="Filter guides">{resourceCategories.map(c=><button key={c} aria-pressed={category===c} onClick={()=>changeCategory(c)}>{c}</button>)}</div>
    {guides.length? <div className="fd-resource-guide-grid">{guides.map(g=>{const Icon=categoryIcons[g.category];const expanded=open===g.id;return <article key={g.id} className={"fd-resource-guide"+(expanded?" is-open":"")}><div className="fd-resource-guide-meta"><span><Icon size={17}/>{g.category}</span><small><Clock3 size={13}/>{g.minutes} min read</small></div><h3>{g.title}</h3><p>{g.description}</p><a className="fd-resource-full-guide" href={"/resources/guides/"+g.id}>Open full guide <ArrowRight size={15}/></a><button className="fd-resource-guide-toggle" aria-expanded={expanded} aria-controls={"guide-"+g.id} onClick={()=>setOpen(expanded?null:g.id)}>{expanded?"Close guide":"Read guide"} <ChevronDown size={17}/></button>{expanded&&<div id={"guide-"+g.id} className="fd-resource-guide-body"><ol>{g.steps.map(step=><li key={step}>{step}</li>)}</ol>{g.note&&<p className="fd-resource-note">{g.note}</p>}<a className="fd-cta fd-cta-primary" href={g.link.href}>{g.link.label}<ArrowRight size={16}/></a></div>}</article>})}</div>:<div className="fd-resource-empty"><Search size={30}/><h3>No matching guides</h3><p>Try another search or browse the full library.</p><button onClick={showAll}>Show all guides</button></div>}
   </section>
   <section className="fd-resource-support"><div className="fd-resource-support-icon"><BookOpen size={36}/></div><div><h2>Explore the FlowDocs journal</h2><p>In-depth articles and step-by-step checklists for eSignatures, sales, small businesses, real estate and more.</p></div><a href="/blog" className="fd-cta fd-cta-primary">Read articles <ArrowRight size={17}/></a></section>
   <section className="fd-resource-faq"><div><span className="fd-kicker"><span/> QUICK ANSWERS</span><h2>Frequently asked questions.</h2><p>Find answers to the most common FlowDocs questions.</p></div><div className="fd-resource-faq-list">{faqs.map(([q,a])=><details key={q}><summary>{q}<ChevronDown size={18}/></summary><p>{a}</p></details>)}</div></section>
   <section className="fd-resource-support"><div className="fd-resource-support-icon"><HelpCircle size={36}/></div><div><h2>Still need a hand?</h2><p>Our team can help with your workspace, billing or signing questions.</p></div><a href="/support" className="fd-cta fd-cta-primary">Contact support <ArrowRight size={17}/></a><a href="mailto:help@flow-sites.com?subject=FlowDocs%20Support" className="fd-resource-email"><Mail size={17}/> Email us</a></section>
  </main><MarketingFooter/></div>;
}
