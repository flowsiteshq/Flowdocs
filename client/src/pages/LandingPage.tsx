import { Button } from "@/components/ui/button";
import { startLogin } from "@/const";
import { ArrowRight, Building2, Check, FileCheck2, LockKeyhole, Play, ShieldCheck, Workflow } from "lucide-react";
import { useLocation } from "wouter";
import { FlowMark } from "@/components/FlowdocsShell";

export default function LandingPage() {
  const [, setLocation] = useLocation();
  return <div className="landing-page enterprise-landing">
    <header className="landing-nav enterprise-nav">
      <FlowMark />
      <nav aria-label="Marketing navigation"><a href="#platform">Platform</a><a href="#operations">Operations</a><a href="#security">Security</a><a href="#resources">Resources</a></nav>
      <div className="enterprise-nav-actions"><button className="landing-signin" onClick={() => startLogin()}>Sign in</button><button className="contact-sales" onClick={() => setLocation("/dashboard")}>Contact sales</button><Button className="flow-button flow-button-dark landing-cta" onClick={() => setLocation("/dashboard")}>Request a demo <ArrowRight size={15} /></Button></div>
    </header>
    <main>
      <section className="landing-hero enterprise-hero">
        <div className="landing-hero-copy enterprise-hero-copy">
          <span className="enterprise-kicker"><Building2 size={14} /> FLOWDOCS FOR BUSINESS</span>
          <h1>Agreement operations,<br />built for <em>how business moves.</em></h1>
          <p>Flowdocs gives teams a controlled system to prepare, route, sign, and govern every agreement—without introducing friction into the work.</p>
          <div className="landing-hero-actions"><Button className="flow-button flow-button-dark" onClick={() => setLocation("/dashboard")}>Explore the platform <ArrowRight size={16} /></Button><button className="watch-link"><span><Play size={13} fill="currentColor" /></span> See the workflow</button></div>
          <div className="enterprise-proof-row"><span><ShieldCheck size={15} /> Auditable activity</span><span><LockKeyhole size={15} /> Controlled access</span><span><Workflow size={15} /> Configurable workflows</span></div>
        </div>
        <div className="landing-art enterprise-art">
          <div className="enterprise-art-grid" />
          <div className="enterprise-document-stack"><div className="enterprise-doc-back" /><div className="art-card enterprise-art-card"><div className="art-card-top"><span className="art-logo">FD</span><span>Master services agreement</span><span>•••</span></div><div className="enterprise-doc-meta"><span>AGREEMENT ID</span><strong>FLO-2026-0847</strong></div><h3>Professional services<br />agreement</h3><div className="art-line-group"><i /><i /><i /><i /></div><div className="art-sign-area"><span>Authorized signature</span><strong>Harper Cole</strong><em>Completed today</em></div></div></div>
          <div className="enterprise-status-card"><span className="enterprise-status-icon"><Check size={16} /></span><div><small>WORKFLOW STATUS</small><strong>Ready for completion</strong><p>All required reviewers have acted.</p></div></div>
          <div className="enterprise-side-card"><span>RECIPIENTS</span><strong>04</strong><small>1 action remaining</small></div>
        </div>
      </section>
      <section className="enterprise-trust-strip"><p>Designed for accountable agreement operations across the business.</p><div><span>PREPARE</span><i /><span>ROUTE</span><i /><span>APPROVE</span><i /><span>SIGN</span><i /><span>RECORD</span></div></section>
      <section id="platform" className="enterprise-overview"><div><p className="eyebrow">ONE OPERATING SYSTEM</p><h2>From request to record,<br /><em>every agreement in order.</em></h2></div><div className="enterprise-overview-copy"><p>Bring legal, sales, finance, procurement, and external stakeholders into a single transparent process. Flowdocs gives each team the right view, the right action, and a durable record of what happened.</p><a onClick={() => setLocation("/dashboard")}>Explore your workspace <ArrowRight size={15} /></a></div></section>
      <section id="operations" className="enterprise-capability-grid">
        <article className="enterprise-capability"><span className="feature-number">01</span><FileCheck2 size={23} /><h3>Run every agreement with control</h3><p>Centralize drafts, signature requests, exceptions, and completed records in a clear operational view.</p><ul><li><Check size={13} /> Live document status</li><li><Check size={13} /> Recipient accountability</li><li><Check size={13} /> Complete audit history</li></ul></article>
        <article className="enterprise-capability enterprise-capability-dark"><span className="feature-number">02</span><Workflow size={23} /><h3>Standardize the process</h3><p>Move recurring work through repeatable templates, defined routing, and consistent field assignments.</p><div className="enterprise-workflow-preview"><span>Request received</span><i /><span>Internal review</span><i /><strong>Signature routing</strong></div></article>
        <article className="enterprise-capability"><span className="feature-number">03</span><LockKeyhole size={23} /><h3>Govern with confidence</h3><p>Keep a durable record of every view, signature, and status change throughout the agreement lifecycle.</p><button onClick={() => setLocation("/templates")}>View templates <ArrowRight size={15} /></button></article>
      </section>
      <section id="security" className="enterprise-security-section"><div className="enterprise-security-copy"><span className="eyebrow">SECURITY & GOVERNANCE</span><h2>Clarity for every<br />high-stakes decision.</h2><p>Flowdocs gives teams a clear, reviewable trail from the first draft through final completion—so the agreement record stays accountable long after the signature.</p><div className="enterprise-security-points"><span><Check size={15} /> Recipient and event history</span><span><Check size={15} /> Secure signing links</span><span><Check size={15} /> Downloadable completion evidence</span></div></div><div className="enterprise-security-panel"><div className="enterprise-panel-head"><span>DOCUMENT ACTIVITY</span><small>FLO-2026-0847</small></div><div className="enterprise-audit-row"><i /><div><strong>Agreement sent for signature</strong><span>Operations team · 10:42 AM</span></div><em>Delivered</em></div><div className="enterprise-audit-row"><i /><div><strong>Recipient completed review</strong><span>Harper Cole · 11:08 AM</span></div><em>Verified</em></div><div className="enterprise-audit-row"><i /><div><strong>Completion record generated</strong><span>Flowdocs · 11:11 AM</span></div><em>Archived</em></div><div className="enterprise-panel-footer"><ShieldCheck size={16} /> Activity is preserved with the document record.</div></div></section>
      <section id="resources" className="enterprise-resource-strip"><div><span className="eyebrow">READY TO OPERATE WITH MORE CLARITY?</span><h2>Bring agreement work into one accountable system.</h2></div><Button className="flow-button flow-button-dark" onClick={() => setLocation("/dashboard")}>Explore Flowdocs <ArrowRight size={16} /></Button></section>
    </main>
    <footer className="landing-footer enterprise-footer"><FlowMark inverse /><p>Agreement operations, in one accountable system.</p><div><a href="#security">Security</a><a href="#resources">Resources</a></div></footer>
  </div>;
}
