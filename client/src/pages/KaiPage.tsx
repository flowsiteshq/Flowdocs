import { useEffect, useRef } from "react";
import { Link, useSearch } from "wouter";
import { ArrowRight, Check, FileText, MessageCircle, Mic, Plus, Sparkles, Clock3 } from "lucide-react";
import { useKaiConcierge } from "@/components/KaiConciergeProvider";
import { trpc } from "@/lib/trpc";
import "./kai-concierge-page.css";

export default function KaiPage() {
  const kai = useKaiConcierge();
  const search = useSearch();
  const attached = useRef("");
  const available = trpc.kai.available.useQuery(undefined, { retry: false });
  const params = new URLSearchParams(search);
  const rawDocument = Number(params.get("document"));
  const documentId = Number.isSafeInteger(rawDocument) && rawDocument > 0 ? rawDocument : undefined;
  const workflowId = params.get("workflow") ?? undefined;
  const voiceRequested = params.get("voice") === "1";
  useEffect(() => {
    kai.open({ voice: voiceRequested });
  }, [voiceRequested]);
  useEffect(() => {
    if (kai.loading || kai.busy || !kai.session) return;
    const request = documentId ? `document:${documentId}` : workflowId ? `workflow:${workflowId}` : "";
    if (!request || attached.current === request || documentId === kai.session.documentId || workflowId === kai.session.workflowId) return;
    attached.current = request;
    void kai.resume(documentId ? { documentId } : { workflowId });
  }, [documentId, workflowId, kai.loading, kai.busy, kai.session?.id]);

  const session = kai.session;
  const notes = session?.messages.filter(message => message.role === "user") ?? [];
  const steps = [
    { title: "Capture your notes", complete: notes.length > 0 },
    { title: "Create the document", complete: !!session?.body.trim() },
    { title: "Design the PDF", complete: !!session?.documentId && !session?.lastError && session?.status !== "working" },
    { title: "Prepare signatures", complete: session?.status === "prepared" },
  ];
  const remaining = available.data ? Math.max(0, available.data.limit - available.data.used) : undefined;
  const lastReply = [...(session?.messages ?? [])].reverse().find(message => message.role === "assistant")?.content;

  return <div className="fd-concierge-page">
    <header className="fd-concierge-hero">
      <div className="fd-concierge-eyebrow"><Sparkles size={16}/> KAI DOCUMENT CONCIERGE</div>
      <h1>Your notes.<br/><em>A finished document.</em></h1>
      <p>Tell Kai what you need. Your conversation, document and next steps stay together as you work.</p>
      <div className="fd-concierge-hero-actions">
        <button className="fd-concierge-primary" onClick={() => kai.open({ voice: true })}><Mic size={18}/> Talk to Kai</button>
        <button className="fd-concierge-secondary" onClick={() => kai.open()}><MessageCircle size={18}/> Continue conversation</button>
      </div>
      <div className="fd-concierge-credit-note"><span><Check size={15}/> One document, one AI credit</span><span>Questions, revisions, design and signature preparation stay with the same document.</span></div>
    </header>

    <nav className="fd-concierge-progress" aria-label="Kai document progress">
      {steps.map((step, index) => <div key={step.title} className={step.complete ? "is-complete" : ""}><span>{step.complete ? <Check size={15}/> : index + 1}</span><strong>{step.title}</strong></div>)}
    </nav>

    <section className="fd-concierge-current">
      <div className="fd-concierge-section-head"><div><span>YOUR CURRENT DOCUMENT</span><h2>{session?.title || (session?.mode === "review" ? "Contract review" : session?.mode === "help" ? "Ask Kai" : "Let’s get the details right.")}</h2></div><span className="fd-concierge-save-state"><Clock3 size={14}/>{kai.loading ? "Restoring your conversation…" : kai.busy ? "Kai is working…" : session ? "Saved conversation" : "Ready when you are"}</span></div>
      {session?.body ? <>
        <article className="fd-concierge-document-preview" aria-label="Current document preview">{session.body.split("\n").map((line, index) => /^#{1,3}\s/.test(line) ? <h3 key={index}>{line.replace(/^#{1,3}\s+/, "")}</h3> : <p key={index}>{line || "\u00a0"}</p>)}</article>
        <div className="fd-concierge-document-actions"><button disabled={kai.busy} className="fd-concierge-secondary" onClick={() => void kai.navigateToStudio()}><FileText size={17}/> Design with Kai <ArrowRight size={16}/></button><button disabled={kai.busy} className="fd-concierge-primary" onClick={() => { kai.open(); void kai.prepare({ prepare: true }); }}>Prepare signatures <ArrowRight size={16}/></button>{session.documentId && <Link href={`/documents/${session.documentId}`} className="fd-concierge-text-link">View saved document</Link>}</div>
      </> : <div className="fd-concierge-start">
        <div className="fd-concierge-start-icon"><MessageCircle size={28}/></div>
        <h3>{notes.length ? "Your details are still here." : "Start with the situation, not a form."}</h3>
        <p>{lastReply || "“Create an NDA for my business,” “turn these meeting notes into a plan,” or “prepare this agreement for signature.” Kai will ask for the missing details and keep going with you."}</p>
        <button className="fd-concierge-text-link" onClick={() => kai.open()}>{notes.length ? "Continue with my notes" : "Tell Kai what you need"} <ArrowRight size={16}/></button>
      </div>}
      {!!notes.length && <details className="fd-concierge-notes"><summary>Details you’ve shared · {notes.length} {notes.length === 1 ? "message" : "messages"}</summary>{notes.map((note, index) => <p key={index}>{note.content}</p>)}</details>}
      {kai.error && <p className="fd-concierge-page-error" role="alert">{kai.error}</p>}
    </section>

    <section className="fd-concierge-bottom">
      <div><h2>Start a separate task</h2><p>Your saved conversations remain available in Kai.</p><div className="fd-concierge-task-actions"><button disabled={kai.busy} onClick={() => void kai.startNew("draft")}><Plus size={16}/> New document</button><button disabled={kai.busy} onClick={() => void kai.startNew("review")}>Review a contract</button><button disabled={kai.busy} onClick={() => void kai.startNew("help")}>Ask a question</button></div></div>
      <div className="fd-concierge-balance"><strong>{remaining ?? "—"}</strong><span>AI document credits available</span><small>{session?.creditUsed ? "This document’s credit is already covered." : "A credit is used when the complete AI draft is saved."}</small></div>
    </section>
    {kai.recent.length>1&&<section className="fd-concierge-history"><div className="fd-concierge-section-head"><div><span>SAVED CONVERSATIONS</span><h2>Pick up where you left off.</h2></div></div><div>{kai.recent.map(item=><button key={item.id} disabled={kai.busy||item.id===session?.id} onClick={()=>{kai.open();void kai.resume({id:item.id});}}><FileText size={18}/><span><strong>{item.title||item.messages.find(message=>message.role==="user")?.content.slice(0,75)||"New conversation"}</strong><small>{item.id===session?.id?"Current conversation":item.creditUsed?"Document credit already covered":"Notes saved"}</small></span><ArrowRight size={16}/></button>)}</div></section>}
  </div>;
}
