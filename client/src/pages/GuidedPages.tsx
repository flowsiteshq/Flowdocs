import { workspaceDraftScope } from "@/lib/workspaceSelection";
import { latestKaiResume, kaiResumePath } from "@/lib/kaiResume";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, FileText, LockKeyhole, MessageCircle, Pencil, Send, ShieldCheck, UploadCloud } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { FlowMark } from "@/components/FlowdocsShell";
import PricingPlans from "@/components/PricingPlans";
import { FLOWDOCS_PLANS, isPlanId } from "../../../shared/plans";
import { INTAKE_PROCESSING_DELAY_MS, IntakeStage, nextProcessingStage, ProcessingStage } from "../../../shared/intakeProcessing";
import { applyIntakeEdit, isAnswered, previousAnswer, resumeIntakeStage, validateIntakeAnswer, type IntakeAnswers, type IntakeAnswerStep } from "../../../shared/intakeBrief";
import "./intake.css";

type IntakeDraft = IntakeAnswers & { intent: string; stage?: IntakeStage };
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
  const [answers, setAnswers] = useState<IntakeAnswers>(() => ({ title: resumedDraft?.title || "", purpose: resumedDraft?.purpose || "", recipient: resumedDraft?.recipient || "", email: resumedDraft?.email || "" }));
  const processingPreview = import.meta.env.DEV ? searchParam("processing") : "";
  const previewStage: IntakeStage = resumedDraft ? resumeIntakeStage(answers, resumedDraft.stage) : processingPreview === "recipient" ? "purpose" : processingPreview === "ready" ? "recipient" : "name";
  const [stage, setStage] = useState<IntakeStage>(previewStage);
  const [processing, setProcessing] = useState<{ next: ProcessingStage; message: string } | null>(() => processingPreview === "purpose" ? nextProcessingStage("name") : processingPreview === "recipient" ? nextProcessingStage("purpose") : processingPreview === "ready" ? nextProcessingStage("recipient") : null);
  const [editing, setEditing] = useState<{ step: IntakeAnswerStep; values: IntakeAnswers } | null>(null);
  const [error, setError] = useState("");
  const composer = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  const documentType = inferDocumentType(intent);
  const blocked = Boolean(processing) || createDocument.isPending;

  useEffect(() => {
    if (!processing || processingPreview) return;
    const timeout = window.setTimeout(() => { setStage(processing.next); setProcessing(null); }, INTAKE_PROCESSING_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [processing, processingPreview]);

  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    if (processing) return;
    const element = composer.current;
    element?.scrollIntoView({ block: "nearest" });
    (element?.querySelector<HTMLElement>("input, textarea") ?? element?.querySelector<HTMLElement>(".intake-ready-actions>button:last-child"))?.focus({ preventScroll: true });
  }, [stage, editing?.step, processing]);

  const saveBriefAndSignIn = () => {
    sessionStorage.setItem(INTAKE_DRAFT_KEY, JSON.stringify({ intent, ...answers, stage }));
    startLogin("/start?resume=1");
  };

  const beginEdit = (step: IntakeAnswerStep) => {
    if (blocked || editing || !isAnswered(step, stage)) return;
    setError("");
    setEditing({ step, values: { ...answers } });
  };

  const activeStep = editing?.step ?? (stage === "ready" ? null : stage);
  const values = editing?.values ?? answers;
  const updateValue = (key: keyof IntakeAnswers, value: string) => {
    setError("");
    if (editing) setEditing({ ...editing, values: { ...editing.values, [key]: value } });
    else setAnswers(current => ({ ...current, [key]: value }));
  };

  const submitAnswer = () => {
    if (blocked || !activeStep) return;
    const issue = validateIntakeAnswer(activeStep, values);
    if (issue) { setError(issue); return; }
    setAnswers(current => applyIntakeEdit(current, activeStep, values));
    setError("");
    if (editing) { setEditing(null); return; }
    setProcessing(nextProcessingStage(activeStep));
  };

  const finish = () => {
    if (blocked || editing || stage !== "ready" || authLoading) return;
    const incomplete = resumeIntakeStage(answers);
    if (incomplete !== "ready") { setStage(incomplete); return; }
    if (!user) return saveBriefAndSignIn();
    createDocument.mutate({ title: answers.title.trim(), message: answers.purpose.trim(), intent: intent.trim(), firstRecipient: { name: answers.recipient.trim(), email: answers.email.trim() } });
  };

  const labels: Record<IntakeAnswerStep, string> = { name: "Working title", purpose: "Purpose", recipient: "First recipient" };
  const questions: { step: IntakeAnswerStep; text: string }[] = [
    { step: "name", text: `I can help you create a ${documentType}. What should we call this document in your workspace? A short title is enough.` },
    { step: "purpose", text: "What is this document meant to cover? A short summary of the purpose is enough." },
    { step: "recipient", text: "Who should receive this first when you are ready to send it? You can add more recipients later." },
  ];
  const displays: Record<IntakeAnswerStep, string> = { name: answers.title, purpose: answers.purpose, recipient: [answers.recipient, answers.email].filter(Boolean).join(" · ") };
  const prior = previousAnswer(stage);
  const assistant = (message: string) => <div className="intake-chat-row intake-chat-flowdocs"><span className="intake-chat-avatar" aria-hidden="true"><MessageCircle size={18}/></span><div className="intake-chat-content"><span className="intake-chat-sender">FlowDocs</span><div className="intake-chat-bubble"><p>{message}</p></div></div></div>;
  const customer = (message: string, step?: IntakeAnswerStep) => <div className="intake-chat-row intake-chat-you"><div className="intake-chat-content"><span className="intake-chat-sender">You{step ? " · " + labels[step] : ""}</span><div className="intake-chat-bubble"><p>{message}</p></div>{step && <div className="intake-chat-meta"><span><Check size={13}/> Saved to brief</span><button type="button" disabled={blocked || !!editing} onClick={() => beginEdit(step)} aria-label={"Edit " + labels[step].toLowerCase()}><Pencil size={13}/> Edit</button></div>}</div></div>;

  return <div className="guided-page intake-page intake-chat-page">
    <header className="guided-header">
      <button onClick={() => setLocation("/")} disabled={blocked || !!editing}><ArrowLeft size={16} /> Back to FlowDocs</button>
      <div className="guided-auth">{user ? <span>Signed in</span> : <>{!authLoading && <button className="text-link" disabled={blocked || !!editing} onClick={saveBriefAndSignIn}>Sign in</button>}</>}</div>
      <FlowMark />
    </header>
    <main className="intake-main">
      <section className="intake-conversation" aria-labelledby="intake-title">
        <div className="intake-heading"><h1 id="intake-title">Let’s shape your document.</h1><p>Answer a few questions to create your brief. You can edit any completed answer before continuing.</p></div>
        <div className="conversation-thread intake-chat-thread" aria-busy={Boolean(processing)}>
          {customer(intent || "I want to create a document.")}
          {questions.map(({step,text}) => (isAnswered(step, stage) || step === stage) && <div className="intake-chat-turn" key={step}>{assistant(text)}{(isAnswered(step, stage) || (processing && step === stage)) && customer(displays[step], step)}</div>)}
          {processing && <div className="intake-chat-row intake-chat-flowdocs" role="status" aria-live="polite"><span className="intake-chat-avatar"><MessageCircle size={18}/></span><div className="intake-chat-content"><span className="intake-chat-sender">FlowDocs</span><div className="intake-chat-bubble"><p>{processing.message}<span className="typing-dots" aria-hidden="true"><i/><i/><i/></span></p></div></div></div>}
          {stage === "ready" && assistant("Your brief is ready. Review your answers, then upload the PDF you want to prepare. Nothing has been sent.")}
        </div>
        <div className="intake-composer" ref={composer}>
          {activeStep ? <form onSubmit={event => { event.preventDefault(); submitAnswer(); }}>
            <div className="intake-composer-header"><strong>{editing ? "Editing " + labels[activeStep].toLowerCase() : labels[activeStep]}</strong>{editing ? <button type="button" onClick={() => {setEditing(null);setError("");}}>Cancel edit</button> : prior && <button type="button" disabled={blocked} onClick={() => beginEdit(prior)}><ArrowLeft size={14}/> Previous answer</button>}</div>
            {activeStep === "name" && <Input aria-label="Working title" value={values.title} onChange={event => updateValue("title", event.target.value)} placeholder="e.g. Music collaboration agreement" maxLength={255} disabled={blocked}/>}
            {activeStep === "purpose" && <Textarea aria-label="Purpose" value={values.purpose} onChange={event => updateValue("purpose", event.target.value)} placeholder="Describe what the agreement should cover…" maxLength={4000} disabled={blocked}/>}
            {activeStep === "recipient" && <div className="intake-recipient-fields"><Input aria-label="Recipient full name" value={values.recipient} onChange={event => updateValue("recipient", event.target.value)} placeholder="Full name" maxLength={255} disabled={blocked}/><Input aria-label="Recipient email" type="email" value={values.email} onChange={event => updateValue("email", event.target.value)} placeholder="Email address" disabled={blocked}/></div>}
            {error && <p className="intake-error" role="alert">{error}</p>}
            <div className="intake-composer-actions"><span>Your answer</span><Button type="submit" disabled={blocked}>{processing ? "Adding to brief…" : editing ? "Save changes" : "Send answer"} <Send size={15}/></Button></div>
          </form> : <div className="intake-ready-actions"><button type="button" disabled={blocked} onClick={() => beginEdit("recipient")}><ArrowLeft size={15}/> Previous answer</button><Button disabled={blocked || authLoading} onClick={finish}>{createDocument.isPending ? "Creating workspace…" : user ? "Continue to PDF upload" : "Sign in to save and upload"} <ArrowRight size={16}/></Button></div>}
        </div>
      </section>
      <aside className="intake-brief" aria-label="Live document brief"><div className="intake-brief-head"><span>Live document brief</span><FileText size={18}/></div><div className="intake-brief-body"><div><span>Document type</span><strong>{documentType}</strong></div>{questions.map(({step}) => <div key={step}><div className="intake-brief-label"><span>{labels[step]}</span>{isAnswered(step, stage) && <button type="button" disabled={blocked || !!editing} onClick={() => beginEdit(step)} aria-label={"Edit " + labels[step].toLowerCase() + " in brief"}><Pencil size={13}/> Edit</button>}</div><strong>{displays[step] || "Waiting for your answer"}</strong></div>)}</div><div className="intake-brief-next"><UploadCloud size={17}/><span>{processing ? "Updating your brief" : "Next: upload your source PDF"}</span></div></aside>
    </main>
    <p className="guided-privacy"><LockKeyhole size={14}/> Your answers prefill your document. Review them before creating a draft.</p>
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
  const resume=user?latestKaiResume(workspaceDraftScope(user)):null;
  return <div className="success-page"><FlowMark /><section>
    {authLoading || checkoutStatus.isLoading && Boolean(user && sessionId) ? <><span className="success-mark">…</span><p className="eyebrow">VERIFYING SUBSCRIPTION</p><h1>Confirming your FlowDocs activation.</h1><p>Please wait while we verify your existing checkout. Do not purchase again.</p></> :
    ready ? <><span className="success-mark"><CheckCircle2 size={27} /></span><p className="eyebrow">SUBSCRIPTION ACTIVE</p><h1>Your workspace is ready to send.</h1><p>{checkoutStatus.data?.planId ? "FlowDocs " + FLOWDOCS_PLANS[checkoutStatus.data.planId].name : "Your FlowDocs plan"} is active for this workspace. Continue to your document and send it when ready.</p><Button className="flow-button flow-button-dark" onClick={() => setLocation(documentId ? `/send/${documentId}` : "/dashboard")}>Continue to FlowDocs <ArrowRight size={16} /></Button>{resume&&<Button className="flow-button flow-button-dark" onClick={()=>setLocation(kaiResumePath(resume.documentId))}>Continue with Kai <ArrowRight size={16}/></Button>}</> :
    !user && sessionId ? <><span className="success-mark">!</span><p className="eyebrow">SIGN IN TO VERIFY</p><h1>Let's confirm your existing payment.</h1><p>Sign in to the same FlowDocs account that started checkout. You do not need to pay again.</p><Button className="flow-button flow-button-dark" onClick={()=>startLogin(window.location.pathname+window.location.search)}>Sign in to verify <ArrowRight size={16}/></Button></> :
    <><span className="success-mark">!</span><p className="eyebrow">ACTIVATION PENDING</p><h1>We're still verifying your subscription.</h1><p>If payment was completed, do not purchase again. Retry verification of the existing checkout or contact support for assistance.</p>{sessionId&&<Button className="flow-button flow-button-dark" disabled={checkoutStatus.isFetching} onClick={()=>checkoutStatus.refetch()}>{checkoutStatus.isFetching?"Verifying…":"Retry verification"}</Button>}<p><a href="/support">Contact support</a> · <a href="/dashboard">Return to workspace</a></p></>}
  </section></div>;
}

export { LegalPage, TermsPage, PrivacyPage, SupportPage } from "./LegalPages";
