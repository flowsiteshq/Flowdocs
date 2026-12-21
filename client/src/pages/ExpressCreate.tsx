import { workspaceDraftScope } from "@/lib/workspaceSelection";
import { DocumentDrop } from "../components/FlowdocsShell";
import { useEffect, useRef, useState, useContext } from "react";
import { Link, useLocation } from "wouter";
import { ArrowRight, ArrowLeft, Check, CheckCircle2, ChevronDown, Download, FileText, FileUp, Loader2, Mic, Plus, Save, Sparkles, Timer, Trash2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { importWordText } from "@/lib/importWord";
import { EXPRESS_CATEGORIES, createExpressStarter, findExpressPlaceholders, type ExpressCategory } from "../../../shared/expressDocuments";
import { kaiSignersSchema } from "../../../shared/kaiSigning";
import { MAX_DRAFT_SIGNERS } from "../../../shared/draftSigners";
import { clearExpressSession, expressFingerprint, readExpressSession, takeExpressPrompt, writeExpressSession, type ExpressDraft } from "@/lib/expressDraft";
import "./express-create.css";

function downloadPdf(base64: string, title: string) {
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${title.replace(/[^a-zA-Z0-9 _-]/g, "").slice(0, 100) || "FlowDocs-document"}.pdf`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ExpressCreate() {
  const { user } = useAuth();
  return user ? <ExpressWorkspace key={workspaceDraftScope(user)} userId={workspaceDraftScope(user)} /> : null;
}

function ExpressWorkspace({ userId }: { userId: number | string }) {
  const [, navigate] = useLocation();
  const [initial] = useState(() => { try { return readExpressSession(sessionStorage, userId); } catch { return null; } });
  const [prompt, setPrompt] = useState(initial?.prompt ?? "");
  const [category, setCategory] = useState<"auto" | ExpressCategory>(initial?.category ?? "auto");
  const [draft, setDraft] = useState<ExpressDraft | null>(initial?.draft ?? null);
  const [savedId, setSavedId] = useState(initial?.savedId);
  const [savedFingerprint, setSavedFingerprint] = useState(initial?.savedFingerprint);
  const [sessionAvailable, setSessionAvailable] = useState(true);
  const [showTemplates, setShowTemplates] = useState(false);
  const recipientKey="flowdocs:recipients:"+userId;
  const [restored]=useState(()=>{
    try {
      const data=JSON.parse(sessionStorage.getItem(recipientKey)||"null");
      if(initial?.draft && data?.key===expressFingerprint(initial.draft.title,initial.draft.body) && Array.isArray(data.rows) && data.rows.length<=MAX_DRAFT_SIGNERS && data.rows.every((r:any)=>typeof r?.name==="string"&&typeof r?.email==="string")) return data.rows as {name:string;email:string}[];
    }catch{}
    return [];
  });
  const [showSigners, setShowSigners] = useState(restored.length>0);
  const [signers, setSigners] = useState<{ name: string; email: string }[]>(restored);
  const [missingValues, setMissingValues] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [signError, setSignError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [pendingReplacement, setPendingReplacement] = useState<(() => void) | null>(null);
  const promptInput = useRef<HTMLTextAreaElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const signerHeading = useRef<HTMLHeadingElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const startedAt = useRef(0);
  const workflow = useRef<{ fingerprint: string; id: string } | null>(initial?.pendingRequest ?? null);
  const utils = trpc.useUtils();
  const workspace = trpc.workspace.preferences.useQuery(undefined, { staleTime: 60000 });
  const brand = trpc.brandKit.get.useQuery(undefined, { staleTime: 60000 });
  const allowance = trpc.kai.available.useQuery(undefined, { retry: false, staleTime: 30000 });
  const contacts = trpc.contacts.list.useQuery(undefined, { enabled: showSigners, staleTime: 60000 });
  const generate = trpc.express.generate.useMutation();
  const save = trpc.studio.save.useMutation();
  const preview = trpc.studio.preview.useMutation();
  const create = trpc.documents.create.useMutation();
  const attach = trpc.documents.attachFile.useMutation();
  const company = workspace.data?.organizationName || brand.data?.companyName || "";
  const busy = generate.isPending || save.isPending || uploading || preview.isPending;
  const markers = draft ? findExpressPlaceholders(draft.body) : [];
  const fingerprint = draft ? expressFingerprint(draft.title, draft.body) : "";
  useEffect(()=>{
    try {
      if(signers.length && draft) sessionStorage.setItem(recipientKey,JSON.stringify({key:fingerprint,rows:signers}));
      else sessionStorage.removeItem(recipientKey);
    }catch{}
  },[recipientKey,signers,fingerprint,draft]);
  const saved = !!savedId && fingerprint === savedFingerprint;

  useEffect(() => {
    const incoming = takeExpressPrompt(userId);
    if (incoming !== null) { setPrompt(incoming); promptInput.current?.focus(); }
  }, [userId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { try { setSessionAvailable(writeExpressSession(sessionStorage, userId, { prompt, category, draft, savedId, savedFingerprint, pendingRequest: workflow.current })); } catch { setSessionAvailable(false); } }, 200);
    return () => window.clearTimeout(timer);
  }, [userId, prompt, category, draft, savedId, savedFingerprint]);

  useEffect(() => {
    if (!generate.isPending) return;
    const timer = window.setInterval(() => setElapsed(performance.now() - startedAt.current), 100);
    return () => window.clearInterval(timer);
  }, [generate.isPending]);

  useEffect(() => {
    if (!draft || saved || sessionAvailable) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft, saved, sessionAvailable]);

  const replaceDraft = (next: ExpressDraft) => {
    setDraft(next); setSavedId(undefined); setSavedFingerprint(undefined); setError("");
    setMissingValues({}); setSignError(""); setShowSigners(false); setSigners([]); setShowTemplates(false);
    window.requestAnimationFrame(() => { reviewHeading.current?.focus(); reviewHeading.current?.scrollIntoView({ block: "start", behavior: "smooth" }); });
  };
  const replaceSafely = (action: () => void) => {
    if (draft?.body.trim() && !saved) setPendingReplacement(() => action);
    else action();
  };
  const newDocument = () => replaceSafely(() => {
    try { clearExpressSession(sessionStorage, userId); } catch {} setDraft(null); setPrompt(""); setCategory("auto");
    setSavedId(undefined); setSavedFingerprint(undefined); setError(""); setSignError(""); setShowSigners(false); setSigners([]);
    workflow.current = null; promptInput.current?.focus();
  });
  const buildStarter = (id: ExpressCategory) => replaceSafely(() => {
    const start = performance.now();
    const result = createExpressStarter(id, prompt, company);
    setCategory(id);
    replaceDraft({ ...result, notice: "Starter draft. Complete the highlighted details and review the wording before use. No AI credit used.", elapsedMs: performance.now() - start });
  });
  const createWithKai = async () => {
    if (busy || prompt.trim().length < 10) { setError("Describe the document in a little more detail, including who it is for and what it should say."); promptInput.current?.focus(); return; }
    if (draft?.body.trim() && !saved) { setPendingReplacement(() => () => void runGeneration()); return; }
    await runGeneration();
  };
  const runGeneration = async () => {
    const requestKey = JSON.stringify([prompt.trim(), category]);
    if (workflow.current?.fingerprint !== requestKey) workflow.current = { fingerprint: requestKey, id: crypto.randomUUID() };
    // Persist the request identity before starting, so a reload retries the same
    // account-scoped job instead of creating a second charge after a lost response.
    try { writeExpressSession(sessionStorage, userId, { prompt, category, draft, savedId, savedFingerprint, pendingRequest: workflow.current }); } catch {}
    setError(""); setElapsed(0); startedAt.current = performance.now();
    try {
      const result = await generate.mutateAsync({ prompt: prompt.trim(), category, workflowId: workflow.current!.id, mode: "ai" });
      const duration = performance.now() - startedAt.current;
      replaceDraft({ ...result, elapsedMs: duration });
      if (result.source === "starter") workflow.current = null;
      void utils.kai.available.invalidate();
    } catch (e) { setError(e instanceof Error ? e.message : "Kai could not create your draft. Your instructions are still here. Try an instant starter or retry."); }
  };
  const updateDraft = (patch: Partial<ExpressDraft>) => setDraft(current => current ? { ...current, ...patch } : current);
  const applyMissingValues = () => {
    if (!draft) return;
    let body = draft.body;
    for (const marker of markers) if (missingValues[marker]?.trim()) body = body.replaceAll(marker, () => missingValues[marker].trim());
    if (body.length > 60000) { setError("These details would exceed the 60,000-character document limit. Shorten the text before applying them."); return; }
    updateDraft({ body }); setMissingValues({});
  };
  const openSignerSetup = () => {
    if (!draft || busy) return;
    setSignError("");
    setShowSigners(true);
    if (!signers.length) setSigners(Array.from({ length: Math.max(1, Math.min(draft.signerRoles.length, MAX_DRAFT_SIGNERS)) }, () => ({ name: "", email: "" })));
    window.requestAnimationFrame(() => {
      signerHeading.current?.focus({ preventScroll: true });
      signerHeading.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
  };
  const saveDraft = async (action: "save" | "studio" | "sign") => {
    if (!draft || busy) return;
    if (!draft.title.trim() || !draft.body.trim()) { setError("Add a title and document text first."); return; }
    if (action === "sign" && markers.length) { setError("Complete the highlighted details before preparing signatures."); return; }
    const parsed = action === "sign" ? kaiSignersSchema.safeParse(signers) : null;
    if (parsed && !parsed.success) { setSignError("Enter a full name and a different, valid email address for every signer."); setShowSigners(true); return; }
    setError(""); setSignError("");
    try {
      const result = await save.mutateAsync({
        id: action === "sign" ? undefined : savedId,
        title: draft.title, body: draft.body,
        suggestedSigners: draft.signerRoles.length ? draft.signerRoles.slice(0, MAX_DRAFT_SIGNERS).map(role => ({ role: role.slice(0, 60) })) : undefined,
        ...(parsed?.success ? { prepare: true, quickSigners: parsed.data } : {}),
      });
      setSavedId(result.id); setSavedFingerprint(fingerprint);
      void utils.documents.list.invalidate();
      void utils.studio.detail.invalidate({ id: result.id });
      try { writeExpressSession(sessionStorage, userId, { prompt, category, draft, savedId: result.id, savedFingerprint: fingerprint, pendingRequest: workflow.current }); } catch {}
      if (action === "studio") navigate(`/studio?draft=${result.id}`);
      else if (action === "sign") { try{sessionStorage.removeItem(recipientKey)}catch{} toast.success("Signature fields are prepared. Review the document and recipients before sending."); navigate(`/send/${result.id}?kai=1`); }
      else toast.success("Document and PDF saved to your workspace.");
    } catch (e) { const message = e instanceof Error ? e.message : "We could not save the document. Your draft is still here."; if (action === "sign") setSignError(message); else setError(message); }
  };
  const download = async () => {
    if (!draft || busy) return;
    try { const result = await preview.mutateAsync({ title: draft.title, body: draft.body }); downloadPdf(result.base64, draft.title); }
    catch (e) { setError(e instanceof Error ? e.message : "PDF could not be generated. Please retry."); }
  };
  const importFile = async (file: File) => {
    if (busy) return;
    setUploading(true); setError("");
    try {
      if (/\.pdf$/i.test(file.name)) {
        if (file.size > 20000000) throw new Error("Choose a PDF smaller than 20 MB.");
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") throw new Error("This file does not appear to be a valid PDF.");
        const { PDFDocument } = await import("pdf-lib");
        let pages: number;
        try { pages = (await PDFDocument.load(bytes)).getPageCount(); } catch { throw new Error("Choose a valid, unencrypted PDF."); }
        if (!pages || pages > 250) throw new Error("PDFs must contain between 1 and 250 pages.");
        const doc = await create.mutateAsync({ title: file.name.replace(/\.pdf$/i, "").slice(0, 255) || "Uploaded document" });
        if (!doc) throw new Error("Unable to create an upload draft.");
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...Array.from(bytes.subarray(offset, offset + 8192)));
        await attach.mutateAsync({ id: doc.id, fileName: file.name.slice(0, 255), mimeType: "application/pdf", dataBase64: btoa(binary) });
        void utils.documents.list.invalidate(); navigate(`/prepare/${doc.id}`);
      } else {
        const start = performance.now();
        if (!/\.(docx|txt)$/i.test(file.name)) throw new Error("Choose a PDF, Word (.docx), or text (.txt) file.");
        if (/\.txt$/i.test(file.name) && file.size > 240000) throw new Error("Choose a text file smaller than 240 KB.");
        const body = /\.txt$/i.test(file.name) ? await file.text() : await importWordText(file);
        if (!body.trim() || body.length > 60000) throw new Error("Import a document with 1–60,000 characters of text.");
        replaceDraft({ title: file.name.replace(/\.[^.]+$/, "").slice(0, 255), body, category: "custom", source: "import", missingDetails: [], signerRoles: [], notice: "Text imported. Review the layout before saving; images and original Word formatting are not retained.", elapsedMs: performance.now() - start });
      }
    } catch (e) { setError(e instanceof Error ? e.message : "We could not import this file."); }
    finally { setUploading(false); if (fileInput.current) fileInput.current.value = ""; }
  };

  const incomingDrop=useContext(DocumentDrop);
  const handledDrop=useRef<File|null>(null);
  useEffect(()=>{
    if(!incomingDrop){handledDrop.current=null;return}
    const {file,consume}=incomingDrop;
    if(handledDrop.current===file)return;
    handledDrop.current=file;
    consume();
    if(busy||pendingReplacement){toast.error("Finish the current step and drop the file again.");return}
    replaceSafely(()=>void importFile(file));
  },[incomingDrop]);

  return <div className="fd-express" style={{paddingBottom:120}}>
    <header className="fd-express-heading"><div><span className="fd-express-eyebrow"><Sparkles size={15} /> CREATE WITH KAI</span><h1>Create a document</h1><p>Drop a PDF, Word (.docx) or text file here, describe it to Kai, or choose a template.</p></div><div className="fd-express-heading-actions"><Link href="/kai?voice=1"><Mic size={16} /> Talk to Kai</Link><Link href="/studio">Document Studio <ArrowRight size={16} /></Link></div></header>
    <div className="fd-express-steps" aria-label="Creation steps"><span className={!draft ? "is-current" : "is-complete"}><i>{draft ? <Check size={13} /> : "1"}</i> Describe</span><b>—</b><span className={draft ? showSigners ? "is-complete" : "is-current" : ""}><i>{showSigners ? <Check size={13} /> : "2"}</i> Review & edit</span><b>—</b><span className={draft && showSigners ? "is-current" : ""}><i>3</i> Save or send</span><small><Timer size={14} /> Drafts stay in this tab</small></div>
    {initial?.draft && draft && draft.title===initial.draft.title && <div className="fd-express-finish"><strong>{saved?"Saved document":"Resume draft"} · {draft.title}</strong><button className="fd-express-primary" onClick={()=>reviewHeading.current?.scrollIntoView({block:"center"})}>Continue editing</button></div>}
    <section className="fd-express-compose" aria-label="Describe your document">
      <div className="fd-express-compose-head"><label htmlFor="express-prompt">What do you need to create?</label><label className="fd-express-select"><span className="sr-only">Document type</span><select aria-label="Document type" value={category} disabled={busy} onChange={e => setCategory(e.target.value as typeof category)}><option value="auto">Let Kai choose</option>{EXPRESS_CATEGORIES.map(c => <option value={c.id} key={c.id}>{c.label}</option>)}</select><ChevronDown size={14} /></label></div>
      <textarea id="express-prompt" ref={promptInput} value={prompt} onChange={e => setPrompt(e.target.value)} maxLength={12000} disabled={busy} placeholder="For example: Write a proposal from Acme Design to River Cafe for a five-page website. The price is $900, delivery is 30 days after approval, and payment is due on completion." onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); void createWithKai(); } }} />
      <div className="fd-express-compose-foot"><span>{company ? <><CheckCircle2 size={15} /> {company}</> : "Include names, purpose, dates and amounts you know."}</span><button className="fd-express-primary" disabled={busy || prompt.trim().length < 10} onClick={() => void createWithKai()}>{generate.isPending ? <><Loader2 size={17} className="fd-express-spin" /> Creating… <span aria-hidden="true">{(elapsed / 1000).toFixed(1)}s</span></> : <><Sparkles size={17} /> Create draft <ArrowRight size={16} /></>}</button></div>
      {generate.isPending && <p className="fd-express-generation" role="status">Kai is drafting your document. Your instructions stay here if the request is interrupted.</p>}
      {allowance.isSuccess && <small className="fd-express-credit-note">{allowance.data.configured && allowance.data.limit ? `${Math.max(0, allowance.data.limit - allowance.data.used)} AI document credits available. A complete AI draft uses one credit; starters are free.` : "Instant starters work without AI credits. Kai requires configured AI access and an eligible account."}</small>}
    </section>
    <div className="fd-express-start-options"><button disabled={busy} aria-expanded={showTemplates} onClick={() => setShowTemplates(!showTemplates)}><Wand2 size={17} /><span>Use an instant starter</span><ChevronDown size={14} /></button><button disabled={busy} onClick={() => replaceSafely(() => fileInput.current?.click())}><FileUp size={17} />{uploading ? "Importing…" : "Upload PDF, Word or text"}</button><button disabled={busy} onClick={() => replaceSafely(() => replaceDraft({ title: "Untitled document", body: "", category: "custom", source: "blank", missingDetails: [], signerRoles: [], notice: null, elapsedMs: 0 }))}><Plus size={17} />Blank document</button><input ref={fileInput} type="file" accept=".pdf,.docx,.txt" hidden onChange={e => { if (e.target.files?.[0]) void importFile(e.target.files[0]); }} /></div>
    {showTemplates && <section className="fd-express-templates" aria-label="Instant starters">{EXPRESS_CATEGORIES.map(c => <button key={c.id} disabled={busy} onClick={() => buildStarter(c.id)}><FileText size={19} /><strong>{c.label}</strong><span>{c.description}</span><small>Open instantly <ArrowRight size={13} /></small></button>)}</section>}
    {uploading&&<p role="status">Importing your document…</p>}
    {error && <div className="fd-express-alert" role="alert">{error}<button aria-label="Dismiss error" onClick={() => setError("")}><X size={17} /></button></div>}
    {!sessionAvailable && <p className="fd-express-alert" role="status">This browser cannot retain your draft. Save to your workspace before leaving this page.</p>}
    {draft ? <section className="fd-express-review" aria-labelledby="express-review-heading">
      <div className="fd-express-review-head"><div><span className={`fd-express-ready ${draft.source === "starter" ? "is-starter" : ""}`}><CheckCircle2 size={15} />{draft.source === "ai" ? "AI draft" : draft.source === "starter" ? "Starter draft" : draft.source === "import" ? "Imported text" : "Your document"}{draft.elapsedMs > 0 && <span>· {(draft.elapsedMs / 1000).toFixed(1)}s</span>}</span><h2 style={{scrollMarginTop:120}} id="express-review-heading" ref={reviewHeading} tabIndex={-1}>Review your document</h2><p>{saved ? "Saved to your workspace." : sessionAvailable ? "Edit the text if needed, then send for signatures or save a draft." : "Save your work to keep it."}</p></div><div className="fd-express-save-actions"><button className="fd-express-primary" disabled={busy || !draft.title.trim() || !draft.body.trim()} aria-expanded={showSigners} aria-controls={showSigners ? "express-signers" : undefined} onClick={openSignerSetup}>Add recipients <ArrowRight size={16} /></button><button disabled={busy} onClick={newDocument}><Plus size={16} />New document</button></div></div>
      {draft.notice && <p className="fd-express-notice" role="status">{draft.notice}</p>}
      <div className="fd-express-editor-grid"><div className="fd-express-edit-panel">
        {markers.length > 0 && <section className="fd-express-missing"><h3>{markers.length} detail{markers.length === 1 ? "" : "s"} to complete</h3><p>Fill these in once. We’ll update every matching place in the document.</p>{markers.map(marker => <label key={marker}>{marker.slice(1, -1)}<input value={missingValues[marker] ?? ""} disabled={busy} placeholder="Enter the confirmed detail" maxLength={2000} onChange={e => setMissingValues(v => ({ ...v, [marker]: e.target.value }))} /></label>)}<button disabled={busy || !Object.values(missingValues).some(v => v.trim())} onClick={applyMissingValues}><Check size={15} />Apply details</button></section>}
        <label className="fd-express-label">Document title<input value={draft.title} disabled={busy} maxLength={255} onChange={e => updateDraft({ title: e.target.value })} /></label>
        <label className="fd-express-label fd-express-body-label">Document text<span>Use ## for section headings. You can edit every word.</span><textarea aria-label="Document text" value={draft.body} disabled={busy} maxLength={60000} onChange={e => updateDraft({ body: e.target.value })} placeholder="Start writing your document…" /></label>
        <small className="fd-express-character-count">{draft.body.length.toLocaleString()} / 60,000 characters</small>
      </div><div className="fd-express-preview-panel"><div className="fd-express-preview-label"><FileText size={15} />Live preview <span>Branding is applied to your PDF</span></div><article className="fd-express-paper" aria-label="Document preview">{company && <div className="fd-express-paper-brand">{company}</div>}<h2>{draft.title || "Your document"}</h2>{draft.body.split("\n").map((line, index) => /^#{1,3}\s/.test(line) ? <h3 key={index}>{line.replace(/^#{1,3}\s+/, "")}</h3> : <p key={index}>{line ? line.split(/(\[[^\]\n]{1,240}\])/g).map((part, j) => markers.includes(part) ? <mark key={j}>{part}</mark> : part) : "\u00a0"}</p>)}{!draft.body && <p className="fd-express-paper-empty">Your document will appear here as you write.</p>}</article><small className="fd-express-preview-note">Text preview. Download the PDF to check final page layout.</small></div></div>
      <div className="fd-express-finish"><div className="fd-express-save-actions"><button className="fd-express-primary" disabled={busy || !draft.title.trim() || !draft.body.trim()} aria-expanded={showSigners} aria-controls={showSigners ? "express-signers" : undefined} onClick={openSignerSetup}>Send for signature <ArrowRight size={16} /></button><button disabled={busy || !draft.title.trim() || !draft.body.trim() || saved} onClick={() => void saveDraft("save")}>{save.isPending && !showSigners ? <Loader2 size={16} className="fd-express-spin" /> : saved ? <CheckCircle2 size={16} /> : <Save size={16} />}{saved ? "Saved" : "Save draft"}</button><button disabled={busy || !draft.title.trim() || !draft.body.trim()} onClick={() => void download()}><Download size={16} />{preview.isPending ? "Creating PDF…" : "Download PDF"}</button><button disabled={busy || !draft.title.trim() || !draft.body.trim()} onClick={() => void saveDraft("studio")}>More editing tools <ArrowRight size={16} /></button></div></div>
      {showSigners && <section className="fd-express-signers" id="express-signers" aria-labelledby="express-signer-heading"><h3 id="express-signer-heading" ref={signerHeading} tabIndex={-1} className="scroll-mt-24">Who needs to sign?</h3><p>Enter each signer’s name and email. We place the signature and date fields automatically.</p>{signers.map((row, i) => <div className="fd-express-signer" onChangeCapture={()=>setSignError("")} key={i}><strong>{draft.signerRoles[i] || `Signer ${i + 1}`}</strong>{!!contacts.data?.length && <label>Saved contact<select aria-label={`Choose contact for signer ${i + 1}`} value="" disabled={busy} onChange={e => { const c = contacts.data.find(c => String(c.id) === e.target.value); if (c) setSigners(rows => rows.map((r, j) => j === i ? { name: c.name, email: c.email } : r)); }}><option value="">Choose a contact…</option>{contacts.data.map(c => <option value={c.id} key={c.id}>{c.name} · {c.email}</option>)}</select></label>}<label>Full name<input aria-label={`Signer ${i + 1} full name`} value={row.name} maxLength={120} disabled={busy} onChange={e => setSigners(rows => rows.map((r, j) => i === j ? { ...r, name: e.target.value } : r))} autoComplete="off" /></label><label>Email address<input aria-label={`Signer ${i + 1} email`} type="email" value={row.email} maxLength={320} disabled={busy} onChange={e => setSigners(rows => rows.map((r, j) => i === j ? { ...r, email: e.target.value } : r))} autoComplete="off" /></label>{signers.length > 1 && <button disabled={busy} aria-label={`Remove signer ${i + 1}`} onClick={() => setSigners(rows => rows.filter((_, j) => j !== i))}><Trash2 size={16} /></button>}</div>)}<div className="fd-express-signer-actions"><button disabled={busy || signers.length >= MAX_DRAFT_SIGNERS} onClick={() => setSigners(rows => [...rows, { name: "", email: "" }])}><Plus size={16} />Add signer</button><button className="fd-express-primary" disabled={busy || markers.length > 0 || !draft.title.trim()} onClick={() => void saveDraft("sign")}>{save.isPending ? <><Loader2 size={16} className="fd-express-spin" /> Preparing…</> : <>Review & send <ArrowRight size={16} /></>}</button></div>{signError && <div className="fd-express-alert" role="alert">{signError}<button aria-label="Dismiss signer error" onClick={() => setSignError("")}><X size={17} /></button></div>}{markers.length > 0 && <p className="fd-express-notice">Complete the {markers.length} highlighted detail{markers.length === 1 ? "" : "s"} above to prepare signatures.</p>}<small>{savedId ? "Preparing signatures creates a separate signing copy. " : ""}Next: review the PDF and confirm delivery. Nothing is emailed until you select Send request.</small></section>}
    </section> : <section className="fd-express-empty"><div className="fd-express-example-paper" aria-hidden="true"><FileText size={32} /><i /><i /><i /></div><h2>One sentence is a great start.</h2><p>Agreements, letters, proposals, invoices, policies, waivers, meeting notes, and the document you haven’t found a template for.</p><div>{EXPRESS_CATEGORIES.slice(0, 4).map(c => <button disabled={busy} key={c.id} onClick={() => { setCategory(c.id); setPrompt(c.example); promptInput.current?.focus(); }}>{c.label} <ArrowRight size={13} /></button>)}</div><small>Have an official form or a scan? Upload the original PDF to preserve its layout.</small></section>}
    <AlertDialog.Root open={!!pendingReplacement} onOpenChange={open => { if (!open) setPendingReplacement(null); }}><AlertDialog.Portal><AlertDialog.Overlay className="fd-express-dialog-overlay" /><AlertDialog.Content className="fd-express-dialog-content"><AlertDialog.Title>Keep your current draft?</AlertDialog.Title><AlertDialog.Description>You have work that has not been saved to your workspace. Starting another document will replace this draft in the editor.</AlertDialog.Description><div><AlertDialog.Cancel asChild><button><ArrowLeft size={16} />Keep editing</button></AlertDialog.Cancel><AlertDialog.Action asChild><button className="fd-express-primary" onClick={() => { const action = pendingReplacement; setPendingReplacement(null); action?.(); }}>Replace draft</button></AlertDialog.Action></div></AlertDialog.Content></AlertDialog.Portal></AlertDialog.Root>
  </div>;
}
