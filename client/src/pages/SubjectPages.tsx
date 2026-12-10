import { FlowBrand } from "@/components/FlowBrand";
import { MarketingHeader, MarketingFooter } from "./LandingPage";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { FLOWDOCS_PLANS } from "../../../shared/plans";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { ArrowRight, BookOpenText, CheckCircle2, CircleHelp, FileCheck2, Landmark, LockKeyhole, Settings2, ShieldCheck, Workflow } from "lucide-react";
import { useLocation } from "wouter";
import NotificationsInbox from "./NotificationsInbox";
import "./subject-pages.css";

function PublicNav() {
  const [, setLocation] = useLocation();
  return <header className="subject-public-header"><button className="subject-wordmark" onClick={() => setLocation("/")}><FlowBrand/></button><nav aria-label="Platform navigation"><button onClick={() => setLocation("/platform")}>Platform</button><button onClick={() => setLocation("/workflow")}>Workflow</button><button onClick={() => setLocation("/security")}>Security</button><button onClick={() => setLocation("/resources")}>Resources</button></nav><Button className="flow-button flow-button-dark" onClick={() => setLocation("/start")}>Start a document <ArrowRight size={15} /></Button></header>;
}

function PublicFooter() {
  const [, setLocation] = useLocation();
  return <footer className="subject-footer"><span>© {new Date().getFullYear()} Flowdocs</span><div><button onClick={() => setLocation("/terms")}>Terms</button><button onClick={() => setLocation("/privacy")}>Privacy</button><button onClick={() => setLocation("/support")}>Contact support</button></div></footer>;
}

function WorkspaceNote() { return <div className="workspace-subject-note"><LockKeyhole size={17} /><p>Every Flowdocs workspace subject has a dedicated route, so operational details remain easy to find and return to.</p></div>; }

export function PlatformPage() {
  const [, setLocation] = useLocation();
  return <div className="subject-page public-subject-page"><PublicNav /><main className="subject-public-main"><section className="subject-hero"><div><p className="eyebrow">FLOWDOCS PLATFORM</p><h1>A controlled workspace for every agreement.</h1><p>Flowdocs keeps documents, recipients, signing fields, and completion records in one clear operating surface.</p><Button className="flow-button flow-button-dark" onClick={() => setLocation("/start")}>Begin with a document brief <ArrowRight size={15} /></Button></div><div className="subject-hero-stamp"><Landmark size={32} /><span>FLOWDOCS</span><strong>PLATFORM</strong></div></section><section className="subject-checklist"><p className="eyebrow">WHAT THIS COVERS</p><article><span>01</span><CheckCircle2 size={18} /><strong>Document lifecycle overview</strong></article><article><span>02</span><CheckCircle2 size={18} /><strong>Reusable workflow controls</strong></article><article><span>03</span><CheckCircle2 size={18} /><strong>Shared workspace context</strong></article></section></main><PublicFooter /></div>;
}

export function WorkflowPage() {
  const [, setLocation] = useLocation();
  return <div className="subject-page public-subject-page"><PublicNav /><main className="subject-public-main"><section className="subject-hero"><div><p className="eyebrow">FLOWDOCS WORKFLOW</p><h1>Move from intent to signature without losing the thread.</h1><p>Start with a request, shape the brief, upload a source PDF, prepare fields, route recipients, and send only when you are ready.</p><Button className="flow-button flow-button-dark" onClick={() => setLocation("/start")}>Begin with a document brief <ArrowRight size={15} /></Button></div><div className="subject-hero-stamp"><Workflow size={32} /><span>FLOWDOCS</span><strong>WORKFLOW</strong></div></section><section className="subject-checklist"><p className="eyebrow">WHAT THIS COVERS</p><article><span>01</span><CheckCircle2 size={18} /><strong>Guided document intake</strong></article><article><span>02</span><CheckCircle2 size={18} /><strong>Recipient routing and signing order</strong></article><article><span>03</span><CheckCircle2 size={18} /><strong>Subscription checkpoint before send</strong></article></section></main><PublicFooter /></div>;
}

export function SecurityPage() {
  const [, setLocation] = useLocation();
  return <div className="fd-home fd-security-page"><MarketingHeader/><main className="fd-home-main">
    <section className="fd-hero fd-security-hero">
      <div className="fd-hero-copy"><span className="fd-kicker"><span/> FLOWDOCS SECURITY</span><h1>Private documents.<br/>Clear accountability.</h1><p>Keep your agreements, recipient access and signing history organized in one controlled workspace.</p><div className="fd-hero-actions"><button className="fd-cta fd-cta-primary" onClick={()=>setLocation("/start")}>Get started <ArrowRight size={17}/></button><a className="fd-cta fd-cta-outline" href="/privacy">Privacy policy</a></div></div>
      <div className="fd-security-visual"><div className="fd-security-shield"><ShieldCheck size={76} strokeWidth={1.4}/></div><span className="fd-kicker fd-kicker-light"><span/> BUILT FOR CONTROL</span><h2>Your documents.<br/>Your workspace.</h2><p>Private storage · Recipient-specific access · Activity history</p></div>
    </section>
    <section className="fd-workflow"><div className="fd-section-intro"><span className="fd-kicker"><span/> DOCUMENT PROTECTION</span><h2>Control at every step.</h2><p>Designed to keep document access and signing activity clear.</p></div><div className="fd-workflow-grid fd-security-grid">{[{Icon:LockKeyhole,title:"Private document storage",text:"Document access is tied to the workspace owner or authorized signing link."},{Icon:ShieldCheck,title:"Protected signing links",text:"Recipient-specific links provide access to assigned signing fields."},{Icon:FileCheck2,title:"Completion records",text:"Track signing activity and retain the completed agreement."}].map(({Icon,title,text},i)=><article className="fd-step" key={title}><span className="fd-step-number">0{i+1}</span><Icon size={29}/><h3>{title}</h3><p>{text}</p></article>)}</div></section>
    <section className="fd-final"><div><span className="fd-kicker"><span/> YOUR NEXT AGREEMENT STARTS HERE</span><h2>Make paperwork flow.</h2></div><button className="fd-cta fd-cta-primary" onClick={()=>setLocation("/start")}>Get started <ArrowRight size={16}/></button></section>
  </main><MarketingFooter/></div>;
}

export function ResourcesPage() {
  const [, setLocation] = useLocation();
  return <div className="subject-page public-subject-page"><PublicNav /><main className="subject-public-main"><section className="subject-hero"><div><p className="eyebrow">FLOWDOCS RESOURCES</p><h1>Guidance for every document workflow.</h1><p>Use practical guides to prepare, send, and manage documents with a clear record at every stage.</p><Button className="flow-button flow-button-dark" onClick={() => setLocation("/start")}>Begin with a document brief <ArrowRight size={15} /></Button></div><div className="subject-hero-stamp"><BookOpenText size={32} /><span>FLOWDOCS</span><strong>RESOURCES</strong></div></section><section className="subject-checklist"><p className="eyebrow">WHAT THIS COVERS</p><article><span>01</span><CheckCircle2 size={18} /><strong>Starting your first document</strong></article><article><span>02</span><CheckCircle2 size={18} /><strong>Preparing and assigning fields</strong></article><article><span>03</span><CheckCircle2 size={18} /><strong>Managing subscriptions and support</strong></article></section></main><PublicFooter /></div>;
}

export function SettingsPage() {
  const [, setLocation] = useLocation();
  const { logout } = useAuth();
  const status = trpc.subscriptions.status.useQuery(undefined, { retry: false });
  const test = trpc.subscriptions.ownerTest.useQuery();
  const portal = trpc.subscriptions.portal.useMutation({ onSuccess: ({url}) => window.location.assign(url), onError: () => toast.error("Unable to open billing portal") });
  return <div className="workspace-subject"><div className="subject-workspace-heading"><div><p className="eyebrow">WORKSPACE SETTINGS</p><h1>Configure your Flowdocs workspace.</h1><p>Manage the operational details that make document work consistent for your organization.</p></div><span className="subject-workspace-icon"><Settings2 size={24} /></span></div><div className="workspace-subject-grid"><article><span>01</span><h2>Workspace profile</h2><p>Review your workspace name and organization context.</p><button onClick={() => setLocation("/settings")}>Open workspace profile <ArrowRight size={14} /></button></article><article><span>02</span><h2>Security preferences</h2><p>Control access and the expectations for document activity.</p><button onClick={() => setLocation("/security")}>Open security preferences <ArrowRight size={14} /></button></article><article><span>03</span><h2>Subscription</h2><p>{test.data ? "Owner pilot — no payment required for testing." : status.data?.active ? ("Your "+(status.data.planId ? FLOWDOCS_PLANS[status.data.planId].name : "FlowDocs")+" plan is active.") : "Review the plan required to send signature requests."}</p>{status.data?.usage&&<p>{status.data.usage.sent} of {status.data.usage.limit} documents sent this month · Up to {status.data.usage.recipients} recipients per document.</p>}{status.data?.active ? <button disabled={portal.isPending} onClick={() => portal.mutate()}>Manage billing <ArrowRight size={14} /></button> : <button onClick={() => setLocation("/upgrade")}>Open subscription <ArrowRight size={14} /></button>}</article></div><Button variant="outline" onClick={async()=>{ await logout(); setLocation("/"); }}>Sign out</Button><WorkspaceNote /></div>;
}

export function HelpCenterPage() {
  const [, setLocation] = useLocation();
  return <div className="workspace-subject"><div className="subject-workspace-heading"><div><p className="eyebrow">GUIDES & RESOURCES</p><h1>Help for each step in the document flow.</h1><p>Find focused guidance for creating, preparing, sending, and completing Flowdocs documents.</p></div><span className="subject-workspace-icon"><CircleHelp size={24} /></span></div><div className="workspace-subject-grid"><article><span>01</span><h2>Start a document</h2><p>Turn an initial idea into an upload-ready document brief.</p><button onClick={() => setLocation("/start")}>Open start a document <ArrowRight size={14} /></button></article><article><span>02</span><h2>Prepare and send</h2><p>Place fields, organize recipients, and send with confidence.</p><button onClick={() => setLocation("/prepare")}>Open prepare and send <ArrowRight size={14} /></button></article><article><span>03</span><h2>Support your workspace</h2><p>Find account, subscription, and security assistance.</p><button onClick={() => setLocation("/support")}>Open support your workspace <ArrowRight size={14} /></button></article></div><WorkspaceNote /></div>;
}

export function NotificationsPage() {
  return <NotificationsInbox />;
}

export function ActivityPage() {
  const [, setLocation] = useLocation();
  return <div className="workspace-subject"><div className="subject-workspace-heading"><div><p className="eyebrow">WORKSPACE ACTIVITY</p><h1>A clear record of what moved forward.</h1><p>Use the activity view to review key document events across your Flowdocs workspace.</p></div><span className="subject-workspace-icon"><FileCheck2 size={24} /></span></div><div className="workspace-subject-grid"><article><span>01</span><h2>Recent documents</h2><p>Review the most recent document changes in your workspace.</p><button onClick={() => setLocation("/documents")}>Open recent documents <ArrowRight size={14} /></button></article><article><span>02</span><h2>Signature progress</h2><p>See current signing status before following up.</p><button onClick={() => setLocation("/documents")}>Open signature progress <ArrowRight size={14} /></button></article><article><span>03</span><h2>Completion records</h2><p>Find completed document evidence and audit history.</p><button onClick={() => setLocation("/documents")}>Open completion records <ArrowRight size={14} /></button></article></div><WorkspaceNote /></div>;
}
