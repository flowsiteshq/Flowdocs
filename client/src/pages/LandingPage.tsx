import { marketingFooterGroups } from "../../../shared/marketingLibrary";
import { homepageIndustryVisuals } from "../../../shared/industryVisuals";
import { STUDIO_TEMPLATES } from "../../../shared/studioTemplates";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import PricingPlans from "@/components/PricingPlans";
import {
  ArrowRight, Bell, Check, CheckCircle2, ChevronDown, CircleHelp, Clock3,
  Download, FileText, FolderOpen, Home, Layers3, LockKeyhole, Menu,
  Pause, PenLine, Play, Plus, RotateCcw, Send, ShieldCheck, Sparkles, Users, Stamp, Signature, Tablet, Search, CalendarCheck,
} from "lucide-react";
import { FormEvent, useState } from "react";
import { useLocation } from "wouter";
import "./landing-redesign.css";

export { FlowBrand as HomeBrand } from "@/components/FlowBrand";
import { FlowBrand as HomeBrand } from "@/components/FlowBrand";

function SignatureInk({ second = false }: { second?: boolean }) {
  // Original illustrative pen strokes, animated as if being drawn on the agreement.
  const paths = second
    ? ["M10 38 C18 32 25 13 34 17 C43 22 25 48 18 46 C12 44 18 36 31 36 C39 35 45 34 47 29 C41 37 48 42 54 34 C62 20 67 28 61 37 C69 33 75 18 80 20 C83 22 77 35 79 37 C90 24 95 22 99 26 C102 30 93 35 99 38 C108 39 112 27 116 27 C121 27 118 35 122 36 C128 37 134 29 139 31 C142 33 140 37 146 34", "M30 46 C68 42 99 49 157 40"]
    : ["M8 31 C17 33 27 22 32 11 C38 1 40 10 35 23 C28 41 16 58 10 53 C5 48 11 42 25 40 C33 40 37 32 42 32 C48 32 36 42 42 43 C52 44 58 31 62 32 C65 33 60 41 64 41 C73 40 79 24 84 23 C90 23 81 39 83 42 C94 42 95 31 101 31 C105 31 102 38 106 39 C114 42 121 27 126 30 C130 32 119 42 127 42 C136 41 141 29 148 30 C155 30 146 42 150 42 C157 41 164 34 171 33", "M23 51 C62 45 113 54 182 42"];
  return <svg className={"fd-signature-ink" + (second ? " fd-signature-second" : "")} viewBox="0 0 190 62" role="img" aria-label={second ? "Illustrative Alex Chen signature" : "Illustrative Jordan Davis signature"}>
    {paths.map((d,i)=><path key={i} className={"fd-ink-stroke fd-ink-"+i} d={d} fill="none" stroke="currentColor" strokeWidth={i===0?2.5:1.7} strokeLinecap="round" strokeLinejoin="round" pathLength="1"/>)}
  </svg>;
}

export function SampleSigningPreview() {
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

export function MarketingHeader() {
  const [, setLocation] = useLocation();
  return <header className="fd-home-nav">
      <a className="fd-home-logo" href="/" aria-label="FlowDocs homepage"><HomeBrand/></a>
      <nav className="fd-home-nav-links" aria-label="Main navigation">
        <a href="/platform">Platform <ChevronDown size={13}/></a><a href="/workflow">How it works</a><a href="/solutions/industries">Industries</a><a href="/#waivers">Waivers</a><a href="/pricing">Pricing</a><a href="/security">Security</a>
      </nav>
      <div className="fd-home-nav-actions"><button type="button" className="fd-home-signin" onClick={()=>startLogin("/dashboard")}>Sign in</button><button className="fd-cta fd-cta-primary fd-cta-nav" onClick={()=>setLocation("/start")}>Get started <ArrowRight size={15}/></button>
        <details className="fd-mobile-menu"><summary aria-label="Open navigation"><Menu size={23}/></summary><nav aria-label="Mobile navigation"><a href="/platform">Platform</a><a href="/workflow">How it works</a><a href="/solutions/industries">Industries</a><a href="/#waivers">Waivers</a><a href="/pricing">Pricing</a><a href="/security">Security</a><a href="/resources">Resources</a><a href="/login">Sign in</a></nav></details>
      </div>
    </header>;
}

export function MarketingFooter() {
  return <footer className="ml-footer"><div className="ml-footer-intro"><a className="ml-brand" href="/" aria-label="FlowDocs home"><img src="/flowdocs-icon.svg" alt="" width={38} height={38}/><span>FlowDocs</span></a><p>Less paperwork. More business.</p><a className="ml-button ml-button-light" href="/start">Explore FlowDocs</a></div><nav className="ml-footer-grid" aria-label="Explore FlowDocs">{marketingFooterGroups.map(group=><div className="ml-footer-group" key={group.group}><h2>{group.group}</h2>{group.links.map(link=><a key={link.path} href={link.path}>{link.label}</a>)}</div>)}</nav><div className="ml-footer-bottom"><span>© {new Date().getFullYear()} FlowDocs</span><span><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/support">Support</a></span></div></footer>;
}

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
    <MarketingHeader/>
    <main className="fd-home-main">
      <section className="fd-hero" aria-labelledby="fd-hero-title">
        <div className="fd-hero-copy">
          <span className="fd-kicker"><span/> THE MODERN DOCUMENT WORKSPACE</span>
          <h1 id="fd-hero-title">Less paperwork.<br/>More business.</h1>
          <p>Draft with Kai AI, edit your agreements, collect signatures and stay on top of every document — in one workspace.</p>
          <div className="fd-hero-actions"><button className="fd-cta fd-cta-primary" onClick={()=>setLocation("/start")}>Get started free <ArrowRight size={17}/></button><a className="fd-cta fd-cta-outline" href="/workflow"><span className="fd-play-icon"><Play size={12} fill="currentColor"/></span> See how it works</a></div>
          <div className="fd-hero-note"><LockKeyhole size={14}/> Three introductory signature requests for eligible verified Google accounts — no card required.</div>
        </div>
        <SampleSigningPreview/>
      </section>
      <section className="fd-feature-strip" aria-label="Core FlowDocs features">{features.map(({Icon,title,description})=><article key={title} className="fd-feature"><span className="fd-feature-icon"><Icon size={29}/></span><div><h2>{title}</h2><p>{description}</p></div></article>)}</section>
      <section className="fd-waivers" id="waivers" aria-labelledby="fd-waiver-title">
        <div className="fd-waiver-header"><div><div className="fd-waiver-eyebrow"><span>FOR RECREATION BUSINESSES</span> FLOWDOCS WAIVERS</div><h2 id="fd-waiver-title">More play.<br/>Less paperwork.</h2><p>Designed for businesses where the fun starts with a signed waiver. Create digital waivers, collect electronic signatures and keep participation records organized — so your guests can get back to the fun.</p></div><a className="fd-waiver-cta" href="/waivers">Create a waiver <ArrowRight size={17}/></a></div>
        <div className="fd-waiver-grid">
          {[{title:"Trampoline parks",caption:"Jump into the fun",description:"A faster check-in experience for busy jump sessions and birthday parties.",position:"left"},{title:"Roller skating rinks",caption:"Keep the good times rolling",description:"Help families and returning guests complete participation paperwork.",position:"center"},{title:"Adventure & climbing centers",caption:"Make every adventure count",description:"Organize activity acknowledgments and participant records in one place.",position:"right"}].map(v=><article className="fd-waiver-card" key={v.title}><div className={"fd-waiver-photo fd-waiver-photo-"+v.position} role="img" aria-label={"Illustrative scene at "+v.title}><span>{v.caption}</span></div><div className="fd-waiver-card-copy"><h3>{v.title}</h3><p>{v.description}</p></div></article>)}
        </div>
        <div className="fd-waiver-features" aria-label="Digital waiver workflows">
          {[{Icon:Tablet,title:"Tablet & online signing",desc:"Share reusable public signing links or QR codes, or open a self-service tablet kiosk."},{Icon:Search,title:"Waiver records",desc:"Search signed participation records by name or email and retrieve the original signed waiver."},{Icon:CalendarCheck,title:"Waiver validity & renewals",desc:"Set automatic expiration dates and share new signing links for renewals."},{Icon:FileText,title:"Waiver design tools",desc:"Create and customize forms using the familiar Design Studio."}].map(({Icon,title,desc})=><article key={title}><Icon size={27}/><div><h3>{title}</h3><p>{desc}</p></div></article>)}
        </div>
        <p className="fd-waiver-note">Images are illustrative. Waiver requirements and retention needs vary by business and jurisdiction.</p>
      </section>
      <section className="fd-industry-showcase" id="industries" aria-labelledby="fd-industry-title">
        <div className="fd-industry-heading"><div><span className="fd-kicker"><span/> MADE FOR PEOPLE. BUILT FOR BUSINESS.</span><h2 id="fd-industry-title">Good agreements bring<br/>people together.</h2><p>From the first conversation to the final signature, give every relationship a clearer way forward.</p></div><a href="/solutions/industries" className="fd-cta fd-cta-outline">Explore all industries <ArrowRight size={16}/></a></div>
        <div className="fd-industry-grid">{homepageIndustryVisuals.map(v=><a className={"fd-industry-card"+(v.id==="fitness-wellness"?" fd-industry-card-featured":"")} key={v.id} href={v.href}><div className="fd-industry-photo"><img src={v.image} alt={v.alt} width={1200} height={800} loading="lazy" decoding="async"/><span>{v.useCase}</span></div><div className="fd-industry-content"><h3>{v.title}</h3><p>{v.description}</p><span className="fd-industry-link">Explore workflows <ArrowRight size={16}/></span></div></a>)}</div>
        <p className="fd-industry-note">Illustrative scenarios, not customer endorsements. Specialized regulatory and identity requirements should be evaluated separately.</p>
      </section>
      <section className="fd-workflow" id="how-it-works">
        <div className="fd-section-intro"><span className="fd-kicker"><span/> A SIMPLER WAY TO WORK</span><h2>From first thought to<br/>final signature.</h2><p>Every agreement deserves a clear path forward. FlowDocs guides you through each step, keeping everything in one place.</p></div>
        <div className="fd-workflow-grid">
          {[{Icon:Sparkles,title:"Describe",text:"Tell FlowDocs what agreement you need and capture the essentials."},{Icon:FolderOpen,title:"Prepare",text:"Create a PDF in Document Studio or upload your own, then place signing fields."},{Icon:Send,title:"Share & sign",text:"Share each recipient's signing link and track progress."},{Icon:CheckCircle2,title:"Complete",text:"Download the signed PDF and keep its completion record in your workspace."}].map(({Icon,title,text},i)=><article key={title} className="fd-step"><span className="fd-step-number">0{i+1}</span><Icon size={25}/><h3>{title}</h3><p>{text}</p></article>)}
        </div>
        <form className="fd-prompt" onSubmit={startFromPrompt}><div className="fd-prompt-copy"><Sparkles size={21}/><div><strong>Start with your idea.</strong><span>Try it now — describe the document you need.</span></div></div><div className="fd-prompt-input"><input value={prompt} onChange={e=>setPrompt(e.target.value)} aria-label="Describe the document you want to create" placeholder="A consulting agreement for a new client…"/><button type="submit" className="fd-cta fd-cta-primary">Start <ArrowRight size={16}/></button></div></form>
      </section>
      <section className="fd-product-suite" id="document-studio">
        <div className="fd-section-intro"><span className="fd-kicker"><span/> FROM CONVERSATION TO CONTRACT</span><h2>One workspace. Every step.</h2><p>Create, personalize and prepare your documents in the new Design Studio, then manage the entire signing workflow.</p></div>
        <div className="fd-product-suite-grid">
          <article><Sparkles size={30}/><h3>Meet Kai AI</h3><p>Describe what you need, ask questions, generate and review drafts, and refine the same deliverable without a new document credit.</p><a href="/kai">Try Kai <ArrowRight size={16}/></a></article>
          <article><FileText size={30}/><h3>Document Studio</h3><p>Write your own agreements, import Word text, start from editable outlines and create a PDF ready for signature.</p><a href="/studio">Open Studio <ArrowRight size={16}/></a></article>
          <article><Signature size={30}/><h3>Signature Studio</h3><p>Create a personalized signature with typed styles or natural drawing tools and download your design.</p><a href="/signature-studio">Explore Signature Studio <ArrowRight size={16}/></a></article>
          <article><Stamp size={30}/><h3>Brand &amp; Seal Studio</h3><p>Personalize your brand identity and create company seals to use on your documents.</p><a href="/settings/branding">Explore Brand &amp; Seal Studio <ArrowRight size={16}/></a></article>
          <article><Clock3 size={30}/><h3>Keep agreements moving</h3><p>Track pending requests, opt in to scheduled reminders and download completed PDFs with signing activity.</p><a href="/documents">Explore your documents <ArrowRight size={16}/></a></article>
        </div>
      </section>
      <section className="fd-product-suite" id="template-library"><div className="fd-section-intro"><span className="fd-kicker"><span/> READY-TO-EDIT STARTING POINTS</span><h2>Start with a template, not a blank page.</h2><p>Adapt a starter outline to your business and review the terms before sending.</p></div><div className="fd-template-library-grid">{STUDIO_TEMPLATES.filter(t=>t.id!=="blank").map(t=><a href={"/studio?template="+t.id} key={t.id}><FileText size={23}/><small>{t.category}</small><h3>{t.title}</h3><p>{t.description}</p><span>Customize <ArrowRight size={15}/></span></a>)}</div></section>
      <section className="fd-security" id="security">
        <div><span className="fd-kicker fd-kicker-light"><span/> DESIGNED FOR CONTROL</span><h2>Private documents.<br/>Clear records.</h2><p>Keep your agreements, signing activity and completed PDFs in a single controlled workspace.</p><a href="/security" className="fd-text-link">Explore document security <ArrowRight size={16}/></a></div>
        <div className="fd-security-cards">{[{Icon:LockKeyhole,title:"Private document storage",text:"Document access is tied to the workspace owner or authorized signing link."},{Icon:Users,title:"Recipient-specific links",text:"Give individual recipients access to their assigned signing fields."},{Icon:FileText,title:"Completion records",text:"Record signing activity and retain the completed agreement."}].map(({Icon,title,text})=><article key={title}><Icon size={22}/><div><h3>{title}</h3><p>{text}</p></div></article>)}</div>
      </section>
      <section className="fd-pricing" id="pricing">
        <div className="fd-section-intro"><span className="fd-kicker"><span/> SIMPLE, FAIR PRICING</span><h2>The right plan for<br/>every kind of business.</h2><p>Three straightforward monthly plans. Choose the volume that fits your business, with no annual contract.</p></div>
        <PricingPlans preview onSelect={planId=>setLocation("/upgrade?plan="+planId)}/>
        <div style={{marginTop:20}}><a className="fd-cta fd-cta-outline" href="/pricing">Compare all plans and pricing <ArrowRight size={16}/></a></div>
        <p className="fd-pricing-note">One sending account per subscription. A document counts once when first sent; reminders and resends do not use another allowance. Limits reset on the first day of each calendar month (UTC). {!billing.data && "Public paid subscriptions are not yet open."}</p>
      </section>
      <section className="fd-product-suite fd-home-faq"><div className="fd-section-intro"><span className="fd-kicker"><span/> QUESTIONS, ANSWERED</span><h2>Everything you need to get started.</h2></div>{[
        ["Can I try FlowDocs without a credit card?","Eligible verified Google accounts with no previous subscription can send up to three introductory documents, with up to two recipients each. Paid plans are optional until this allowance is used."],
        ["Do recipients need a FlowDocs account?","No. Send a recipient-specific link, and they can complete their assigned fields in their browser."],
        ["Can I import an existing Word document?","Document Studio imports the text and headings from .docx documents. Complex layouts and embedded objects are not retained; upload the original as a PDF if exact formatting matters."],
        ["How does Kai AI billing work?","A completed draft or review consumes one AI document credit. Questions and revisions of the same deliverable do not use another credit within fair-use limits."],
        ["Can I remind someone to sign?","Yes. You can manually resend pending requests, or enable scheduled reminders for an outstanding agreement."],
        ["Can I cancel my subscription?","Open Billing & usage in the workspace to manage your subscription through Stripe and review the effective cancellation date."]
      ].map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
      <section className="fd-final"><div><span className="fd-kicker"><span/> YOUR NEXT AGREEMENT STARTS HERE</span><h2>Make paperwork flow.</h2></div><button className="fd-cta fd-cta-primary" onClick={()=>setLocation("/start")}>Get started free <ArrowRight size={16}/></button></section>
    </main>
    <MarketingFooter/>
  </div>;
}
