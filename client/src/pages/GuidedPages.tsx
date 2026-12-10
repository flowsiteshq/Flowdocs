import { latestKaiResume, kaiResumePath } from "@/lib/kaiResume";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, FileText, LockKeyhole, Mail, MessageCircle, ShieldCheck, UploadCloud } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { FlowMark } from "@/components/FlowdocsShell";
import PricingPlans from "@/components/PricingPlans";
import { FLOWDOCS_PLANS, isPlanId } from "../../../shared/plans";
import { INTAKE_PROCESSING_DELAY_MS, IntakeStage, nextProcessingStage, ProcessingStage } from "../../../shared/intakeProcessing";
import "./intake.css";

type IntakeDraft = { intent: string; title: string; purpose: string; recipient: string; email: string };
const INTAKE_DRAFT_KEY = "flowdocs_pending_intake";

function searchParam(name: string) { return new URLSearchParams(window.location.search).get(name) ?? ""; }
function getPendingIntake(): IntakeDraft | null {
  try {
    const stored = sessionStorage.getItem(INTAKE_DRAFT_KEY);
    return stored ? JSON.parse(stored) as IntakeDraft : null;
  } catch { return null; }
}

function inferDocumentType(intent: string) {
  const value = intent.toLowerCase();
  if (value.includes("consult")) return "consulting agreement";
  if (value.includes("nda") || value.includes("non-disclosure")) return "non-disclosure agreement";
  if (value.includes("employ")) return "employment agreement";
  if (value.includes("lease") || value.includes("rental")) return "lease agreement";
  if (value.includes("invoice")) return "invoice or payment agreement";
  return "document agreement";
}

export function GuidedStartPage() {
  const [, setLocation] = useLocation();
  const { user, loading: authLoading } = useAuth();
  const resumedDraft = useMemo(() => searchParam("resume") === "1" ? getPendingIntake() : null, []);
  const createDocument = trpc.documents.create.useMutation({
    onSuccess: document => {
      if (!document) return;
      sessionStorage.removeItem("flowdocs_start_prompt");
      sessionStorage.removeItem(INTAKE_DRAFT_KEY);
      setLocation(`/prepare/${document.id}`);
    },
    onError: () => toast.error("We couldn't create your document draft. Please try again."),
  });
  const [intent] = useState(() => searchParam("intent") || resumedDraft?.intent || sessionStorage.getItem("flowdocs_start_prompt") || "");
  const [title, setTitle] = useState(() => resumedDraft?.title || "");
  const [purpose, setPurpose] = useState(() => resumedDraft?.purpose || "");
  const [recipient, setRecipient] = useState(() => resumedDraft?.recipient || "");
  const [email, setEmail] = useState(() => resumedDraft?.email || "");
  const processingPreview = import.meta.env.DEV ? searchParam("processing") : "";
  const previewStage: IntakeStage = resumedDraft ? "ready" : processingPreview === "recipient" ? "purpose" : processingPreview === "ready" ? "recipient" : "name";
  const [stage, setStage] = useState<IntakeStage>(previewStage);
  const [processing, setProcessing] = useState<{ next: ProcessingStage; message: string } | null>(() => processingPreview === "purpose" ? nextProcessingStage("name") : processingPreview === "recipient" ? nextProcessingStage("purpose") : processingPreview === "ready" ? nextProcessingStage("recipient") : null);
  const documentType = inferDocumentType(intent);

  useEffect(() => {
    if (!processing || processingPreview) return;
    const timeout = window.setTimeout(() => { setStage(processing.next); setProcessing(null); }, INTAKE_PROCESSING_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [processing, processingPreview]);

  const saveBriefAndSignIn = () => {
    sessionStorage.setItem(INTAKE_DRAFT_KEY, JSON.stringify({ intent, title, purpose, recipient, email }));
    startLogin("/start?resume=1");
  };

  const moveForward = () => {
    if (processing) return;
    if (stage === "name") {
      if (!title.trim()) return toast.error("Give this document a working name so we can keep it organized.");
      setProcessing(nextProcessingStage("name"));
      return;
    }
    if (stage === "purpose") {
      if (!purpose.trim()) return toast.error("Add a short description so the brief is useful to you later.");
      setProcessing(nextProcessingStage("purpose"));
      return;
    }
    if (stage === "recipient") {
      if (!recipient.trim() || !email.trim()) return toast.error("Add the first recipient’s name and email to continue.");
      setProcessing(nextProcessingStage("recipient"));
      return;
    }
    if (!user) return saveBriefAndSignIn();
    createDocument.mutate({ title: title.trim(), message: purpose.trim(), intent: intent.trim(), firstRecipient: { name: recipient.trim(), email: email.trim() } });
  };

  const isProcessing = Boolean(processing);
  const typingIndicator = processing ? (
    <div className="conversation-message assistant-message typing-message" role="status" aria-live="polite">
      <span className="assistant-avatar"><MessageCircle size={15} /></span>
      <div><small>FLOWDOCS IS WORKING</small><p>{processing.message}<span className="typing-dots" aria-hidden="true"><i /><i /><i /></span></p><span className="why-we-ask">Your answers are being added to the live document brief.</span></div>
    </div>
  ) : null;

  return <div className="guided-page intake-page">
    <header className="guided-header">
      <button onClick={() => setLocation("/")} disabled={isProcessing}><ArrowLeft size={16} /> Back to Flowdocs</button>
      <div className="guided-auth">{user ? <span>Signed in as {user.email ?? "your Google account"}</span> : <><span>Build your brief before signing in</span>{!authLoading && <button className="text-link" onClick={() => startLogin("/start")}>Sign in</button>}</>}</div>
      <FlowMark />
    </header>
    <main className="intake-main">
      <section className="intake-conversation">
        <div className="intake-heading"><p className="eyebrow">FLOWDOCS INTAKE</p><h1>Let’s shape your document.</h1><p>We’ll ask a few focused questions, then take you to upload your source file.</p></div>
        <div className="conversation-thread" aria-busy={isProcessing}>
          <div className="conversation-message customer-message"><small>YOU</small><p>{intent || "I want to create a document."}</p></div>
          <div className="conversation-message assistant-message"><span className="assistant-avatar"><MessageCircle size={15} /></span><div><small>FLOWDOCS</small><p>I can help you create a <strong>{documentType}</strong>. First, what should we call this document in your workspace?</p><span className="why-we-ask">Why we ask: this keeps drafts, approvals, and completion records easy to find.</span></div></div>
          <div className={`conversation-response ${stage === "name" ? "current" : "complete"}`}><label><span>Document name</span><Input autoFocus value={title} onChange={event => setTitle(event.target.value)} placeholder={`For example: ${documentType.replace(/^./, character => character.toUpperCase())}`} disabled={stage !== "name" || isProcessing} /></label>{stage === "name" && <Button className="flow-button flow-button-dark" disabled={isProcessing} onClick={moveForward}>{isProcessing ? "Thinking…" : <>Continue <ArrowRight size={15} /></>}</Button>}</div>
          {processing?.next === "purpose" ? typingIndicator : null}
          {stage !== "name" && <><div className="conversation-message assistant-message"><span className="assistant-avatar"><FileText size={15} /></span><div><small>FLOWDOCS</small><p>Great. What is this document meant to cover? A short plain-language summary is enough.</p><span className="why-we-ask">Why we ask: we add this to the document brief so the purpose stays clear during preparation.</span></div></div><div className={`conversation-response ${stage === "purpose" ? "current" : "complete"}`}><label><span>What this document is for</span><Textarea value={purpose} onChange={event => setPurpose(event.target.value)} placeholder="For example: define scope, fees, and project timing for a new client engagement" disabled={stage !== "purpose" || isProcessing} /></label>{stage === "purpose" && <Button className="flow-button flow-button-dark" disabled={isProcessing} onClick={moveForward}>{isProcessing ? "Thinking…" : <>Save purpose <ArrowRight size={15} /></>}</Button>}</div>{processing?.next === "recipient" ? typingIndicator : null}</>}
          {(stage === "recipient" || stage === "ready") && <><div className="conversation-message assistant-message"><span className="assistant-avatar"><Mail size={15} /></span><div><small>FLOWDOCS</small><p>Who should receive this first when you are ready to send it?</p><span className="why-we-ask">Why we ask: we’ll prefill the signing route; you can add more people before delivery.</span></div></div><div className={`conversation-response recipient-response ${stage === "recipient" ? "current" : "complete"}`}><div className="guided-two-column"><Input value={recipient} onChange={event => setRecipient(event.target.value)} placeholder="Full name" disabled={stage !== "recipient" || isProcessing} /><Input value={email} onChange={event => setEmail(event.target.value)} placeholder="work@email.com" disabled={stage !== "recipient" || isProcessing} /></div>{stage === "recipient" && <Button className="flow-button flow-button-dark" disabled={isProcessing} onClick={moveForward}>{isProcessing ? "Thinking…" : <>Add recipient <ArrowRight size={15} /></>}</Button>}</div>{processing?.next === "ready" ? typingIndicator : null}</>}
          {stage === "ready" && <div className="conversation-message assistant-message ready-message"><span className="assistant-avatar"><UploadCloud size={15} /></span><div><small>FLOWDOCS</small><p>Your brief is ready. Next, upload the PDF you want to prepare and place the fields your recipient needs to complete.</p><Button className="flow-button flow-button-dark" disabled={createDocument.isPending} onClick={moveForward}>{createDocument.isPending ? "Creating workspace…" : user ? "Continue to PDF upload" : "Sign in to save and upload"} <ArrowRight size={15} /></Button>{!user && <span className="why-we-ask">You can complete this brief without an account. Sign-in is only needed to save it to a secure workspace.</span>}</div></div>}
        </div>
      </section>
      <aside className="intake-brief"><div className="intake-brief-head"><span>LIVE DOCUMENT BRIEF</span><FileText size={17} /></div><div className="intake-brief-body"><div><span>Document type</span><strong>{documentType}</strong></div><div><span>Working title</span><strong>{title || "Waiting for your answer"}</strong></div><div><span>Purpose</span><strong>{purpose || "Waiting for your answer"}</strong></div><div><span>First recipient</span><strong>{recipient ? `${recipient}${email ? ` · ${email}` : ""}` : "Waiting for your answer"}</strong></div></div><div className="intake-brief-next"><UploadCloud size={15} /><span>{isProcessing ? "Flowdocs is updating this brief" : user ? "Next after this brief: upload source PDF" : "Sign in to save this brief and upload your source PDF"}</span></div></aside>
    </main>
    <p className="guided-privacy"><LockKeyhole size={14} /> Your answers stay in your Flowdocs workspace and prefill the next steps.</p>
  </div>;
}

export function UpgradePage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const documentId = Number(searchParam("document")) || undefined;
  const requested = searchParam("plan");
  const selected = isPlanId(requested) ? requested : undefined;
  const billingEnabled = trpc.subscriptions.billingEnabled.useQuery();
  const checkout = trpc.subscriptions.checkout.useMutation({ onSuccess: ({ url }) => { window.location.assign(url); }, onError: error => toast.error(error.message || "Checkout is temporarily unavailable.") });
  const cancelled = searchParam("checkout") === "cancelled";
  return <div className="upgrade-page"><header className="guided-header"><button onClick={() => setLocation(documentId ? `/send/${documentId}` : user ? "/dashboard" : "/")}><ArrowLeft size={16}/> Back</button><FlowMark/></header><main className="fd-upgrade-plans"><div className="fd-upgrade-heading"><p className="eyebrow">FLOWDOCS SUBSCRIPTIONS</p><h1>Choose your plan.</h1><p>Simple monthly billing with no annual commitment. All plans include our core preparation and electronic signature workflow.</p></div>
  {cancelled && <p className="fd-upgrade-notice">Checkout was not completed. Your draft remains available.</p>}
  {!billingEnabled.data && <p className="fd-upgrade-notice">Public subscriptions are not yet open. You can explore the plans and begin a document brief in the meantime.</p>}
  <PricingPlans selected={selected} enabled={!!billingEnabled.data} busy={checkout.isPending} onSelect={planId=>{if(!user){startLogin("/upgrade?"+new URLSearchParams({plan:planId,...(documentId?{document:String(documentId)}:{})}).toString());return;}checkout.mutate({documentId,planId});}}/>
  <p className="fd-pricing-note">Document allowances reset each calendar month (UTC). Resends do not count again. One sending account per subscription.</p>
  {!billingEnabled.data&&<Button className="flow-button flow-button-dark" onClick={()=>setLocation("/start")}>Start a document brief <ArrowRight size={16}/></Button>}
  </main></div>;
}

export function SubscriptionSuccessPage() {
  const [, setLocation] = useLocation();
  const {user,loading:authLoading} = useAuth();
  const sessionId = useMemo(() => searchParam("session_id"), []);
  const documentId = useMemo(() => Number(searchParam("document")) || undefined, []);
  const checkoutStatus = trpc.subscriptions.session.useQuery({ sessionId }, { enabled: Boolean(sessionId && user), retry: 2, retryDelay: attempt=>Math.min(2000*(attempt+1),5000) });
  useEffect(() => { if (checkoutStatus.data?.active && sessionId) sessionStorage.setItem("flowdocs_subscription_session", sessionId); }, [checkoutStatus.data?.active, sessionId]);
  const ready = checkoutStatus.data?.active;
  const resume=user?latestKaiResume(user.id):null;
  return <div className="success-page"><FlowMark /><section>
    {authLoading || checkoutStatus.isLoading && Boolean(user && sessionId) ? <><span className="success-mark">…</span><p className="eyebrow">VERIFYING SUBSCRIPTION</p><h1>Confirming your FlowDocs activation.</h1><p>Please wait while we verify your existing checkout. Do not purchase again.</p></> :
    ready ? <><span className="success-mark"><CheckCircle2 size={27} /></span><p className="eyebrow">SUBSCRIPTION ACTIVE</p><h1>Your workspace is ready to send.</h1><p>{checkoutStatus.data?.planId ? "FlowDocs " + FLOWDOCS_PLANS[checkoutStatus.data.planId].name : "Your FlowDocs plan"} is active for this workspace. Continue to your document and send it when ready.</p><Button className="flow-button flow-button-dark" onClick={() => setLocation(documentId ? `/send/${documentId}` : "/dashboard")}>Continue to FlowDocs <ArrowRight size={16} /></Button>{resume&&<Button className="flow-button flow-button-dark" onClick={()=>setLocation(kaiResumePath(resume.documentId))}>Continue with Kai <ArrowRight size={16}/></Button>}</> :
    !user && sessionId ? <><span className="success-mark">!</span><p className="eyebrow">SIGN IN TO VERIFY</p><h1>Let's confirm your existing payment.</h1><p>Sign in to the same FlowDocs account that started checkout. You do not need to pay again.</p><Button className="flow-button flow-button-dark" onClick={()=>startLogin(window.location.pathname+window.location.search)}>Sign in to verify <ArrowRight size={16}/></Button></> :
    <><span className="success-mark">!</span><p className="eyebrow">ACTIVATION PENDING</p><h1>We're still verifying your subscription.</h1><p>If payment was completed, do not purchase again. Retry verification of the existing checkout or contact support for assistance.</p>{sessionId&&<Button className="flow-button flow-button-dark" disabled={checkoutStatus.isFetching} onClick={()=>checkoutStatus.refetch()}>{checkoutStatus.isFetching?"Verifying…":"Retry verification"}</Button>}<p><a href="/support">Contact support</a> · <a href="/dashboard">Return to workspace</a></p></>}
  </section></div>;
}

export { LegalPage, TermsPage, PrivacyPage, SupportPage } from "./LegalPages";
