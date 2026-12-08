import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import {
  ArrowRight, Bell, Check, CheckCircle2, ChevronDown, CircleHelp, Clock3,
  Download, FileText, FolderOpen, Home, Layers3, LockKeyhole, Menu,
  Pause, PenLine, Play, Plus, RotateCcw, Send, ShieldCheck, Sparkles, Users,
} from "lucide-react";
import { FormEvent, useState } from "react";
import { useLocation } from "wouter";
import "./landing-redesign.css";

function HomeBrand({ inverse = false }: { inverse?: boolean }) {
  return <span className={"fd-brand" + (inverse ? " fd-brand-inverse" : "")}>
    <span className="fd-brand-symbol" aria-hidden="true"><i/><i/><i/></span><span>FlowDocs</span>
  </span>;
}

function SignatureInk({ second = false }: { second?: boolean }) {
  // Original illustrative pen strokes, animated as if being drawn on the agreement.
  const paths = second
    ? ["M10 38 C18 32 25 13 34 17 C43 22 25 48 18 46 C12 44 18 36 31 36 C39 35 45 34 47 29 C41 37 48 42 54 34 C62 20 67 28 61 37 C69 33 75 18 80 20 C83 22 77 35 79 37 C90 24 95 22 99 26 C102 30 93 35 99 38 C108 39 112 27 116 27 C121 27 118 35 122 36 C128 37 134 29 139 31 C142 33 140 37 146 34", "M30 46 C68 42 99 49 157 40"]
    : ["M8 31 C17 33 27 22 32 11 C38 1 40 10 35 23 C28 41 16 58 10 53 C5 48 11 42 25 40 C33 40 37 32 42 32 C48 32 36 42 42 43 C52 44 58 31 62 32 C65 33 60 41 64 41 C73 40 79 24 84 23 C90 23 81 39 83 42 C94 42 95 31 101 31 C105 31 102 38 106 39 C114 42 121 27 126 30 C130 32 119 42 127 42 C136 41 141 29 148 30 C155 30 146 42 150 42 C157 41 164 34 171 33", "M23 51 C62 45 113 54 182 42"];
  return <svg className={"fd-signature-ink" + (second ? " fd-signature-second" : "")} viewBox="0 0 190 62" role="img" aria-label={second ? "Illustrative Alex Chen signature" : "Illustrative Jordan Davis signature"}>
    {paths.map((d,i)=><path key={i} className={"fd-ink-stroke fd-ink-"+i} d={d} fill="none" stroke="currentColor" strokeWidth={i===0?2.5:1.7} strokeLinecap="round" strokeLinejoin="round" pathLength="1"/>)}
  </svg>;
}

function SampleSigningPreview() {
  const [paused, setPaused] = useState(false);
  const [replay, setReplay] = useState(0);
  const menu = [
    { Icon: Home, label: "Overview" }, { Icon: FileText, label: "Documents", active: true },
    { Icon: Layers3, label: "Templates" }, { Icon: Users, label: "Recipients" }, { Icon: Clock3, label: "Activity" },
  ];
  return <div className="fd-preview-wrap">
    <div className="fd-preview-halo" aria-hidden="true"/>
    <div className={"fd-demo" + (paused ? " fd-demo-paused" : "")} key={replay}>
      <aside className="fd-demo-sidebar" aria-hidden="true">
        <HomeBrand inverse/>
        <span className="fd-demo-workspace-label">WORKSPACE</span>
        {menu.map(({Icon,label,active})=><div key={label} className={"fd-demo-nav"+(active?" fd-demo-nav-active":"")}><Icon size={15}/><span>{label}</span></div>)}
        <div className="fd-demo-side-bottom"><div className="fd-demo-side-icon"><CircleHelp size={15}/> Help & resources</div><div className="fd-demo-org"><span>A</span><div>Acme Co.<small>Workspace</small></div><ChevronDown size={12}/></div></div>
      </aside>
      <div className="fd-demo-main">
        <div className="fd-demo-topbar" aria-hidden="true"><div><span>Documents</span><span className="fd-demo-slash">/</span><strong>Service agreement</strong></div><div className="fd-demo-top-icons"><Bell size={15}/><span className="fd-demo-avatar fd-demo-avatar-dark">JD</span></div></div>
        <div className="fd-demo-heading">
          <div><div className="fd-demo-overline"><span>PDF</span> ELECTRONIC SIGNATURE</div><h2>Service Agreement</h2><p>Service_Agreement.pdf · 2 pages</p></div>
          <div className="fd-demo-heading-actions" aria-hidden="true"><div className="fd-demo-avatars"><span className="fd-demo-avatar">JD</span><span className="fd-demo-avatar fd-demo-avatar-sand">AC</span><span className="fd-demo-avatar fd-demo-avatar-add"><Plus size={12}/></span></div><span className="fd-demo-status"><span className="fd-status-pending"><Clock3 size={12}/> Awaiting signatures</span><span className="fd-status-complete"><Check size={13}/> Completed</span></span></div>
        </div>
        <div className="fd-demo-body">
          <div className="fd-demo-thumbnails" aria-hidden="true">{[1,2].map(n=><div className={"fd-demo-thumbnail"+(n===1?" fd-demo-thumbnail-active":"")} key={n}><div><i/><i/><i/><i/><i/><i/><i/></div><span>{n}</span></div>)}</div>
          <div className="fd-demo-paper-wrap">
            <article className="fd-demo-paper" aria-label="Illustrative service agreement with an animated signature preview">
              <span className="fd-paper-kicker">ACME CO. &nbsp; / &nbsp; AGREEMENT 001</span>
              <h3>Service Agreement</h3>
              <p>This Service Agreement is made between Acme Co. (“Client”) and the service provider, effective on the agreed date.</p>
              <h4>1. Services</h4><p>The provider will deliver the services described in the scope of work, subject to the terms of this agreement.</p>
              <h4>2. Acceptance</h4><p>By signing below, both parties acknowledge the terms of this agreement.</p>
              <div className="fd-paper-lines" aria-hidden="true"><i/><i/><i/></div>
              <div className="fd-paper-signatures">
                <div className="fd-paper-signatory"><span>Client</span><div className="fd-sign-field fd-sign-field-first"><SignatureInk/><span className="fd-sign-check"><Check size={10}/></span><span className="fd-sign-placeholder">Click to sign</span></div><strong>Jordan Davis</strong><small>Acme Co.</small></div>
                <div className="fd-paper-signatory"><span>Provider</span><div className="fd-sign-field fd-sign-field-second"><SignatureInk second/><span className="fd-sign-check"><Check size={10}/></span><span className="fd-sign-placeholder">Click to sign</span></div><strong>Alex Chen</strong><small>Service provider</small></div>
              </div>
              <div className="fd-paper-footer"><span>FlowDocs sample agreement</span><span>1 / 2</span></div>
            </article>
          </div>
          <aside className="fd-demo-details" aria-hidden="true">
            <h3>Document details</h3>
            <div className="fd-demo-detail"><span><FileText size={13}/> Status</span><div className="fd-detail-status"><span className="fd-detail-pending">Pending</span><span className="fd-detail-completed">Completed</span></div></div>
            <div className="fd-demo-detail"><span><Users size={13}/> Recipients</span><div className="fd-recipient-count"><span className="fd-count-zero">0 of 2 signed</span><span className="fd-count-one">1 of 2 signed</span><span className="fd-count-two">2 of 2 signed</span></div></div>
            <div className="fd-demo-detail"><span><Clock3 size={13}/> Sent</span><strong>Just now</strong></div>
            <div className="fd-demo-completion"><CheckCircle2 size={18}/><div><strong>All signatures collected</strong><small>Signed PDF is ready.</small></div></div>
            <div className="fd-demo-download"><Download size={14}/> Download PDF</div>
            <div className="fd-demo-activity"><Clock3 size={13}/> Activity <ChevronDown size={12}/></div>
          </aside>
        </div>
      </div>
    </div>
    <div className="fd-demo-caption"><span><span className="fd-demo-live-dot"/> Illustrative signing workspace</span><div className="fd-demo-controls">
      <button type="button" onClick={()=>setPaused(v=>!v)} aria-label={paused?"Resume signing animation":"Pause signing animation"}>{paused?<Play size={14}/>:<Pause size={14}/>}<span>{paused?"Play":"Pause"}</span></button>
      <button type="button" onClick={()=>{setReplay(v=>v+1);setPaused(false);}} aria-label="Replay signing animation"><RotateCcw size={14}/><span>Replay</span></button>
    </div></div>
  </div>;
}

const features = [
  { Icon: FileText, title: "Prepare with ease", description: "Upload an agreement, add recipients, and place signature, date, and text fields exactly where you need them." },
  { Icon: PenLine, title: "Sign from anywhere", description: "Send a signing link and let recipients review and sign documents from their own device." },
  { Icon: ShieldCheck, title: "Stay in control", description: "Follow each signature, maintain an activity record, and keep completed documents organized." },
];

export default function LandingPage() {
  const [, setLocation] = useLocation();
  const [prompt, setPrompt] = useState("");
  const billing = trpc.subscriptions.billingEnabled.useQuery(undefined, { retry: false });
  const startFromPrompt = (event: FormEvent) => {
    event.preventDefault();
    const intent = prompt.trim();
    if (!intent) { setLocation("/start"); return; }
    sessionStorage.setItem("flowdocs_start_prompt", intent);
    setLocation("/start?intent="+encodeURIComponent(intent));
  };
  return <div className="fd-home">
    <header className="fd-home-nav">
      <a className="fd-home-logo" href="/" aria-label="FlowDocs homepage"><HomeBrand/></a>
      <nav className="fd-home-nav-links" aria-label="Main navigation">
        <a href="/platform">Platform <ChevronDown size={13}/></a><a href="#how-it-works">How it works</a><a href="#pricing">Pricing</a><a href="/security">Security</a>
      </nav>
      <div className="fd-home-nav-actions"><button type="button" className="fd-home-signin" onClick={()=>startLogin("/dashboard")}>Sign in</button><button className="fd-cta fd-cta-primary fd-cta-nav" onClick={()=>setLocation("/start")}>Get started <ArrowRight size={15}/></button>
        <details className="fd-mobile-menu"><summary aria-label="Open navigation"><Menu size={23}/></summary><nav aria-label="Mobile navigation"><a href="/platform">Platform</a><a href="#how-it-works">How it works</a><a href="#pricing">Pricing</a><a href="/security">Security</a><a href="/resources">Resources</a><a href="/login">Sign in</a></nav></details>
      </div>
    </header>
    <main className="fd-home-main">
      <section className="fd-hero" aria-labelledby="fd-hero-title">
        <div className="fd-hero-copy">
          <span className="fd-kicker"><span/> THE MODERN DOCUMENT WORKSPACE</span>
          <h1 id="fd-hero-title">Less paperwork.<br/>More business.</h1>
          <p>Prepare, send and sign documents in one beautifully simple workspace.</p>
          <div className="fd-hero-actions"><button className="fd-cta fd-cta-primary" onClick={()=>setLocation("/start")}>Get started free <ArrowRight size={17}/></button><a className="fd-cta fd-cta-outline" href="#how-it-works"><span className="fd-play-icon"><Play size={12} fill="currentColor"/></span> See how it works</a></div>
          <div className="fd-hero-note"><LockKeyhole size={14}/> Your documents. Your signatures. Your workspace.</div>
        </div>
        <SampleSigningPreview/>
      </section>
      <section className="fd-feature-strip" aria-label="Core FlowDocs features">{features.map(({Icon,title,description})=><article key={title} className="fd-feature"><span className="fd-feature-icon"><Icon size={29}/></span><div><h2>{title}</h2><p>{description}</p></div></article>)}</section>
      <section className="fd-workflow" id="how-it-works">
        <div className="fd-section-intro"><span className="fd-kicker"><span/> A SIMPLER WAY TO WORK</span><h2>From first thought to<br/>final signature.</h2><p>Every agreement deserves a clear path forward. FlowDocs guides you through each step, keeping everything in one place.</p></div>
        <div className="fd-workflow-grid">
          {[{Icon:Sparkles,title:"Describe",text:"Tell FlowDocs what agreement you need and capture the essentials."},{Icon:FolderOpen,title:"Prepare",text:"Upload your PDF, add recipients, and place fields through a guided workflow."},{Icon:Send,title:"Share & sign",text:"Share each recipient's signing link and track progress."},{Icon:CheckCircle2,title:"Complete",text:"Download the signed PDF and keep its completion record in your workspace."}].map(({Icon,title,text},i)=><article key={title} className="fd-step"><span className="fd-step-number">0{i+1}</span><Icon size={25}/><h3>{title}</h3><p>{text}</p></article>)}
        </div>
        <form className="fd-prompt" onSubmit={startFromPrompt}><div className="fd-prompt-copy"><Sparkles size={21}/><div><strong>Start with your idea.</strong><span>Try it now — describe the document you need.</span></div></div><div className="fd-prompt-input"><input value={prompt} onChange={e=>setPrompt(e.target.value)} aria-label="Describe the document you want to create" placeholder="A consulting agreement for a new client…"/><button type="submit" className="fd-cta fd-cta-primary">Start <ArrowRight size={16}/></button></div></form>
      </section>
      <section className="fd-security" id="security">
        <div><span className="fd-kicker fd-kicker-light"><span/> DESIGNED FOR CONTROL</span><h2>Private documents.<br/>Clear records.</h2><p>Keep your agreements, signing activity and completed PDFs in a single controlled workspace.</p><a href="/security" className="fd-text-link">Explore document security <ArrowRight size={16}/></a></div>
        <div className="fd-security-cards">{[{Icon:LockKeyhole,title:"Private document storage",text:"Document access is tied to the workspace owner or authorized signing link."},{Icon:Users,title:"Recipient-specific links",text:"Give individual recipients access to their assigned signing fields."},{Icon:FileText,title:"Completion records",text:"Record signing activity and retain the completed agreement."}].map(({Icon,title,text})=><article key={title}><Icon size={22}/><div><h3>{title}</h3><p>{text}</p></div></article>)}</div>
      </section>
      <section className="fd-pricing" id="pricing">
        <div className="fd-section-intro"><span className="fd-kicker"><span/> SIMPLE PRICING</span><h2>Professional tools.<br/>One simple plan.</h2><p>Everything you need to organize agreement workflows, prepare PDFs, and collect electronic signatures.</p></div>
        <article className="fd-plan"><span className="fd-plan-label">FLOWDOCS PROFESSIONAL</span><div className="fd-price">$12 <span>/ month</span></div><p>Designed for individuals and small teams.</p><ul><li><Check size={17}/> Document preparation and signing</li><li><Check size={17}/> Reusable templates</li><li><Check size={17}/> Completed PDFs and activity records</li></ul><button className="fd-cta fd-cta-primary" onClick={()=>setLocation(billing.data?"/upgrade":"/start")}>{billing.data?"Get started with Professional":"Start a document brief"} <ArrowRight size={16}/></button>{!billing.data&&<small>Public paid subscriptions are not yet open.</small>}</article>
      </section>
      <section className="fd-final"><div><span className="fd-kicker"><span/> YOUR NEXT AGREEMENT STARTS HERE</span><h2>Make paperwork flow.</h2></div><button className="fd-cta fd-cta-primary" onClick={()=>setLocation("/start")}>Get started free <ArrowRight size={16}/></button></section>
    </main>
    <footer className="fd-home-footer"><div><a href="/" aria-label="FlowDocs homepage"><HomeBrand/></a><p>Less paperwork. More business.</p></div><div className="fd-footer-links"><a href="/resources">Resources</a><a href="/terms">Terms of Use</a><a href="/privacy">Privacy Policy</a><a href="/support">Contact Support</a></div><span>© {new Date().getFullYear()} FlowDocs</span></footer>
  </div>;
}
