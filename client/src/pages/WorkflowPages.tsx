import { paintSignature, signatureImage } from "@/lib/signatureDrawing";
import { hasSignatureInk, signaturePoint, type SignatureStroke } from "../../../shared/signatureStrokes";
import "./signature-refinement.css";
import { FlowBrand } from "@/components/FlowBrand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { canCompleteSigning, sendReadiness } from "../../../shared/flowdocs";
import { accessibleFieldLabel, signingErrorMessage } from "../../../shared/accessibility";
import { hasVerifiedSubscriptionSession, subscriptionGateMessage, subscriptionUpgradePath } from "../../../shared/subscription";
import { ArrowLeft, ArrowRight, CalendarDays, Check, ChevronRight, CircleAlert, FileText, GripVertical, ImageUp, MoreHorizontal, PenLine, Plus, Send, Signature, Sparkles, Stamp, Type, Upload } from "lucide-react";
import { ChangeEvent, PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useLocation, useRoute } from "wouter";

const fieldTools = [
  { type: "signature" as const, label: "Signature", icon: Signature },
  { type: "initials" as const, label: "Initials", icon: PenLine },
  { type: "date" as const, label: "Date signed", icon: CalendarDays },
  { type: "text" as const, label: "Text field", icon: Type },
];

type PreparedField = (typeof fieldTools)[number];
type RecipientInput = { name: string; email: string };

export function PreparePage() {
  const [, setLocation] = useLocation();
  const [, params] = useRoute("/prepare/:id");
  const documentId = Number(params?.id);
  const detailQuery = trpc.documents.detail.useQuery({ id: documentId || 1 }, { enabled: Number.isFinite(documentId) });
  const utils = trpc.useUtils();
  const [fields, setFields] = useState<PreparedField[]>([]);
  const [fileName, setFileName] = useState("Upload a document.pdf");
  const uploadMutation = trpc.documents.attachFile.useMutation({ onSuccess: () => { utils.documents.detail.invalidate({ id: documentId }); toast.success("PDF securely uploaded to this document."); }, onError: () => toast.error("PDF upload failed. Please try a file smaller than 20 MB.") });
  const fieldsMutation = trpc.documents.fields.useMutation({ onSuccess: () => { utils.documents.detail.invalidate({ id: documentId }); setLocation(`/send/${documentId}`); }, onError: () => toast.error("Your prepared fields could not be saved.") });
  const templateMutation = trpc.templates.create.useMutation({ onSuccess: () => toast.success("Document saved as a reusable template.") });

  useEffect(() => { if (detailQuery.data?.document) setFileName(detailQuery.data.document.title); }, [detailQuery.data?.document]);
  if (!Number.isFinite(documentId)) return <div className="editor-screen"><header className="editor-header"><button className="back-link" onClick={() => setLocation("/documents")}><ArrowLeft size={16} /> Documents</button><div className="editor-title"><strong>Select a draft to prepare</strong></div><div /></header><div className="workflow-empty"><FileText size={24} /><h1>Start with a document draft</h1><p>Create a draft from the Documents page, then upload a PDF and prepare its fields.</p><Button className="flow-button flow-button-dark" onClick={() => setLocation("/documents")}>Go to documents</Button></div></div>;
  const addField = (field: PreparedField) => { setFields(current => [...current, field]); toast.success(`${field.label} added to page 1`); };
  const uploadFile = (event: ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (!file) return; if (file.type !== "application/pdf") { toast.error("Please upload a PDF document."); return; } const reader = new FileReader(); reader.onload = () => { const base64 = String(reader.result).split(",")[1]; if (base64) uploadMutation.mutate({ id: documentId, fileName: file.name, mimeType: "application/pdf", dataBase64: base64 }); }; reader.readAsDataURL(file); setFileName(file.name); };
  const continueToSend = () => fieldsMutation.mutate({ id: documentId, fields: fields.map((field, index) => ({ fieldType: field.type, label: field.label, isRequired: true, page: 1, x: 34 + (index % 2) * 27, y: 55 + index * 10, width: 120, height: 34 })) });
  return <div className="editor-screen"><header className="editor-header"><button className="back-link" onClick={() => setLocation("/documents")}><ArrowLeft size={16} /> Documents</button><div className="editor-title"><strong>{fileName}</strong><span>{detailQuery.data?.document.fileUrl ? "PDF attached · draft saved" : "Draft saved · attach a PDF when ready"}</span></div><div><Button variant="outline" onClick={() => templateMutation.mutate({ name: detailQuery.data?.document.title ?? "Flowdocs template", sourceDocumentId: documentId })}>Save as template</Button><Button className="flow-button flow-button-dark" disabled={fieldsMutation.isPending} onClick={continueToSend}>Continue <ArrowRight size={16} /></Button></div></header><div className="editor-body"><aside className="field-toolbox"><p className="eyebrow">ADD FIELDS</p><span className="field-recipient"><span className="avatar-chip">?</span> Assign recipients next <ChevronRight size={14} /></span>{fieldTools.map(field => <button key={field.type} onClick={() => addField(field)}><field.icon size={17} /><span>{field.label}</span><Plus size={14} /></button>)}<label className="upload-replace"><Upload size={15} /> {uploadMutation.isPending ? "Uploading…" : "Attach or replace PDF"}<input type="file" accept="application/pdf" onChange={uploadFile} /></label></aside><main className="document-canvas-wrap"><div className="canvas-meta"><span>Page 1 of 1</span><span>100%</span></div><div className="prepared-document"><div className="prepared-doc-header"><span>FLOWDOCS / PREPARED</span><span>Secure draft</span></div><h1>{detailQuery.data?.document.title ?? "Your agreement"}</h1><p>{detailQuery.data?.document.fileUrl ? "Your PDF is securely attached. Add the required fields below to define what each recipient needs to complete." : "Attach a PDF from the field panel, then place the fields recipients must complete."}</p><div className="prepared-copy"><i /><i /><i /><i /><i /></div><div className="prepared-section"><strong>Signature fields</strong><p>Fields added here will be saved with this document when you continue.</p></div>{fields.map((field, index) => <button className={`placed-field placed-field-${field.type}`} key={`${field.type}-${index}`} style={{ top: `${55 + index * 10}%`, left: `${34 + (index % 2) * 27}%` }}><field.icon size={15} /> {field.label}</button>)}</div></main><aside className="editor-side"><p className="eyebrow">DOCUMENT STATUS</p><div className="editor-side-note"><CircleAlert size={16} /><p>{detailQuery.data?.document.fileUrl ? "A PDF has been securely stored for this draft." : "No PDF attached yet. You can still prepare the signing layout."}</p></div><button className="page-control"><FileText size={16} /> Page 1 <span>1</span></button></aside></div></div>;
}

export function SendPage() {
  const [, setLocation] = useLocation();
  const [, params] = useRoute("/send/:id");
  const documentId = Number(params?.id);
  const detailQuery = trpc.documents.detail.useQuery({ id: documentId || 1 }, { enabled: Number.isFinite(documentId) });
  const contactsQuery = trpc.contacts.list.useQuery();
  const [ordered, setOrdered] = useState(true);
  const [message, setMessage] = useState("Hi,\n\nPlease review and sign this agreement when you have a moment. Thank you!");
  const [recipients, setRecipients] = useState<RecipientInput[]>([{ name: "", email: "" }]);
  const [fieldAssignments, setFieldAssignments] = useState<Record<number, number>>({});
  const ownerTest = trpc.subscriptions.ownerTest.useQuery();
  const accountSubscription = trpc.subscriptions.status.useQuery(undefined, { retry: false });
  const [subscriptionSessionId] = useState(() => typeof window === "undefined" ? "" : window.sessionStorage.getItem("flowdocs_subscription_session") ?? "");
  const sendMutation = trpc.documents.send.useMutation({ onSuccess: result => { toast.success(result.delivery.mode === "manual" ? "Signing links created. Copy links to share with recipients." : result.delivery.failed ? "Request created; some email deliveries failed. Copy links from the document." : "Signature request emailed."); setLocation(`/documents/${documentId}`); }, onError: error => { if (error.message.includes("subscription")) { toast.error("An active subscription is required before documents can be sent."); setLocation(subscriptionUpgradePath(documentId)); } else toast.error(error.message || "We couldn't send this document."); } });
  useEffect(() => { if (detailQuery.data?.recipients.length) setRecipients(detailQuery.data.recipients.map(recipient => ({ name: recipient.name, email: recipient.email }))); }, [detailQuery.data?.recipients]);
  useEffect(() => { const preparedFields = detailQuery.data?.fields ?? []; if (preparedFields.length) setFieldAssignments(current => preparedFields.reduce<Record<number, number>>((next, field) => ({ ...next, [field.id]: current[field.id] ?? 1 }), current)); }, [detailQuery.data?.fields]);
  if (!Number.isFinite(documentId)) return <div className="workflow-empty"><Send size={24} /><h1>Choose a prepared document</h1><p>Open a saved draft to configure its recipients and send it for signature.</p><Button className="flow-button flow-button-dark" onClick={() => setLocation("/documents")}>Go to documents</Button></div>;
  const updateRecipient = (index: number, key: keyof RecipientInput, value: string) => setRecipients(current => current.map((recipient, currentIndex) => currentIndex === index ? { ...recipient, [key]: value } : recipient));
  const selectContact = (name: string, email: string) => setRecipients(current => [{ name, email }, ...current.slice(1)]);
  const submit = () => { const cleaned = recipients.filter(recipient => recipient.name.trim() && recipient.email.trim()).map((recipient, index) => ({ name: recipient.name.trim(), email: recipient.email.trim(), signingOrder: index + 1 })); const preparedFields = detailQuery.data?.fields ?? []; const assignments = preparedFields.map(field => ({ fieldId: field.id, signingOrder: fieldAssignments[field.id] ?? 1 })); const readinessError = sendReadiness({ hasSourcePdf: Boolean(detailQuery.data?.document.fileUrl), fieldCount: preparedFields.length, recipientCount: cleaned.length, assignmentCount: assignments.length }); if (readinessError) { toast.error(readinessError); return; } if (!ownerTest.data && !accountSubscription.data?.active && !hasVerifiedSubscriptionSession(subscriptionSessionId)) { toast.message(subscriptionGateMessage(subscriptionSessionId) ?? "Choose a Flowdocs plan before sending your first document."); setLocation(subscriptionUpgradePath(documentId)); return; } sendMutation.mutate({ id: documentId, message, recipients: cleaned, fieldAssignments: assignments, subscriptionSessionId: accountSubscription.data?.active ? undefined : subscriptionSessionId || undefined }); };
  return <div className="send-page"><header className="editor-header"><button className="back-link" onClick={() => setLocation(`/prepare/${documentId}`)}><ArrowLeft size={16} /> Prepare</button><div className="editor-title"><strong>Send for signature</strong><span>{detailQuery.data?.document.title ?? "Flowdocs document"}</span></div><div /></header><main className="send-content"><section><p className="eyebrow">STEP 2 OF 2</p><h1>Who needs to sign?</h1><p className="send-intro">Set the order, write a brief note, then send your agreement on its way.</p><div className="send-toggle"><button onClick={() => setOrdered(true)} className={ordered ? "selected" : ""}>Sign in order <span>One at a time</span></button><button onClick={() => setOrdered(false)} className={!ordered ? "selected" : ""}>Sign in any order <span>Everyone together</span></button></div>{contactsQuery.data?.length ? <div className="contact-select-row"><span>Saved contacts</span>{contactsQuery.data.slice(0, 3).map(contact => <button key={contact.id} onClick={() => selectContact(contact.name, contact.email)}>{contact.name}</button>)}</div> : null}<div className="recipient-editor"><div className="recipient-editor-head"><strong>Recipients</strong><button onClick={() => setRecipients(current => [...current, { name: "", email: "" }])}><Plus size={15} /> Add recipient</button></div>{recipients.map((recipient, index) => <div className="recipient-form" key={index}><GripVertical size={17} /><span className="recipient-number">{ordered ? index + 1 : "•"}</span><Input value={recipient.name} onChange={event => updateRecipient(index, "name", event.target.value)} placeholder="Recipient name" /><Input value={recipient.email} onChange={event => updateRecipient(index, "email", event.target.value)} placeholder="email@company.com" /><button className="icon-button" onClick={() => setRecipients(current => current.length === 1 ? current : current.filter((_, currentIndex) => currentIndex !== index))}><MoreHorizontal size={18} /></button></div>)}</div>{detailQuery.data?.fields.length ? <div className="field-assignment-list"><strong>Assign prepared fields</strong>{detailQuery.data.fields.map(field => <label key={field.id}><span>{field.label}</span><select value={fieldAssignments[field.id] ?? 1} onChange={event => setFieldAssignments(current => ({ ...current, [field.id]: Number(event.target.value) }))}>{recipients.map((recipient, index) => <option value={ordered ? index + 1 : 1} key={index}>{recipient.name || `Recipient ${index + 1}`}</option>)}</select></label>)}</div> : null}<label className="message-field"><span>Message to recipients <small>Optional</small></span><Textarea value={message} onChange={event => setMessage(event.target.value)} /></label></section><aside className="send-summary"><div className="summary-doc"><span className="document-type-icon"><FileText size={18} /></span><div><strong>{detailQuery.data?.document.title ?? "Flowdocs document"}</strong><p>1 page · {detailQuery.data?.fields.length ?? 0} prepared fields</p></div></div><div className="send-summary-copy"><span>DELIVERY</span><p>Each recipient receives a secure, private link to sign in their browser.</p></div><Button className="flow-button flow-button-dark full-width" disabled={sendMutation.isPending} onClick={submit}><Send size={16} /> Send request</Button></aside></main></div>;
}

export function SigningPage() {
  const [, params] = useRoute("/sign/:token");
  const token = params?.token ?? "";
  return <SigningRequest key={token} token={token}/>;
}

function SigningRequest({token}: {token:string}) {
  const [, setLocation] = useLocation();
  const isPublicToken = token.length >= 16;
  const signingQuery = trpc.signing.get.useQuery({ token }, { enabled: isPublicToken });
  const utils = trpc.useUtils();
  const [mode, setMode] = useState<"type" | "draw" | "upload">("type");
  const [signature, setSignature] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [fieldValues, setFieldValues] = useState<Record<number, string>>({});
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<number|null>(null);
  const strokes = useRef<SignatureStroke[]>([]);
  const [originalImage,setOriginalImage] = useState("");
  const [refinedImage,setRefinedImage] = useState("");
  const [adopted,setAdopted] = useState<"original"|"refined">("original");
  const completeMutation = trpc.signing.complete.useMutation({ onSuccess: () => { toast.success("Signature recorded."); utils.signing.get.invalidate({ token }); }, onError: () => toast.error("We couldn't complete this signature request.") });
  const uploadSignatureMutation = trpc.signing.uploadSignature.useMutation({ onSuccess: () => { utils.signing.get.invalidate({ token }); toast.success("Signature image securely uploaded."); }, onError: () => toast.error("Signature image upload failed. Use a PNG or JPG under 5 MB.") });
  useEffect(() => { if (signingQuery.data?.recipient.name) setSignature(signingQuery.data.recipient.name); }, [signingQuery.data?.recipient.name]);
  const busy = completeMutation.isPending || uploadSignatureMutation.isPending;
  const selectedDrawing = adopted === "refined" && refinedImage ? refinedImage : originalImage;
  useEffect(() => { if(mode==="draw"&&canvasRef.current) paintSignature(canvasRef.current,strokes.current); },[mode]);
  const invalidateRefinement=()=>{setRefinedImage("");setAdopted("original");setAgreed(false);};
  const startDraw = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas=canvasRef.current;
    if(!canvas||busy||drawing.current!==null||event.button!==0)return;
    if(strokes.current.length>=200){toast.error("Clear the signature before adding more strokes.");return;}
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    drawing.current=event.pointerId;
    invalidateRefinement();
    strokes.current.push([signaturePoint(event.clientX,event.clientY,canvas.getBoundingClientRect())]);
    paintSignature(canvas,strokes.current);
  };
  const draw = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas=canvasRef.current;
    if(!canvas||drawing.current!==event.pointerId||busy)return;
    const stroke=strokes.current.at(-1);
    if(!stroke||stroke.length>=4000)return;
    const point=signaturePoint(event.clientX,event.clientY,canvas.getBoundingClientRect());
    const last=stroke.at(-1);
    if(last&&Math.hypot(point.x-last.x,point.y-last.y)<0.2)return;
    stroke.push(point);
    paintSignature(canvas,strokes.current);
    setHasDrawn(hasSignatureInk(strokes.current));
  };
  const stopDraw=(event:ReactPointerEvent<HTMLCanvasElement>)=>{
    if(drawing.current!==event.pointerId)return;
    if(event.type==="pointerup")draw(event);
    drawing.current=null;
    const ink=hasSignatureInk(strokes.current);
    setHasDrawn(ink);
    setOriginalImage(ink?signatureImage(strokes.current):"");
    const canvas=canvasRef.current;
    if(canvas?.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
  };
  const clearDrawing=()=>{
    if(busy)return;
    strokes.current=[];drawing.current=null;
    if(canvasRef.current)paintSignature(canvasRef.current,[]);
    setHasDrawn(false);setOriginalImage("");invalidateRefinement();
  };
  const changeMode=(next:"type"|"draw"|"upload")=>{if(busy)return;setMode(next);setAgreed(false);};
  const refineDrawing=()=>{
    if(!hasDrawn||drawing.current!==null||busy)return;
    setOriginalImage(signatureImage(strokes.current));
    setRefinedImage(signatureImage(strokes.current,true));
    setAdopted("original");setAgreed(false);
  };
  const chooseDrawing=(choice:"original"|"refined")=>{
    if(busy||choice==="refined"&&!refinedImage)return;
    setAdopted(choice);setAgreed(false);
  };
  if (signingQuery.isLoading) return <div className="workflow-empty"><Signature size={24} /><h1>Opening secure signature request</h1><p>We are loading the document assigned to you.</p></div>;
  if (!isPublicToken || signingQuery.isError || signingQuery.data === null) return <div className="workflow-empty"><CircleAlert size={24} /><h1>This signing link is unavailable</h1><p>It may have expired, been completed, or no longer be active.</p></div>;
  const request = signingQuery.data;
  if (request?.recipient.status === "signed") return <div className="workflow-empty"><Check size={24} /><h1>Your signature is complete</h1><p>Your signature was recorded.</p>{request.document.completionUrl && <a href={request.document.completionUrl+"?token="+encodeURIComponent(token)} target="_blank" rel="noreferrer">Download signed PDF</a>}<Button className="flow-button flow-button-dark" onClick={() => setLocation("/")}>Return to Flowdocs</Button></div>;
  const title = request?.document.title ?? "Freelance services agreement";
  const signerName = request?.recipient.name ?? "Harper Cole";
  const signatureValue = mode === "draw" ? (hasDrawn && selectedDrawing ? (adopted==="refined"?"Refined handwritten signature":"Drawn signature") : "") : mode === "upload" ? (request?.recipient.signatureKey ? "Uploaded signature" : "") : signature;
  const requiredValues = request?.fields.filter(field => field.isRequired && field.fieldType !== "signature").map(field => fieldValues[field.id] ?? "") ?? [];
  const uploadSignatureImage = (event: ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (!file) return; setAgreed(false); if (!(file.type === "image/png" || file.type === "image/jpeg")) { toast.error("Please select a PNG or JPG signature image."); return; } if (!request) { setSignature("Uploaded signature"); toast.success("Signature image ready to use"); return; } const reader = new FileReader(); reader.onload = () => { const dataBase64 = String(reader.result).split(",")[1]; if (dataBase64) uploadSignatureMutation.mutate({ token, fileName: file.name, mimeType: file.type as "image/png" | "image/jpeg", dataBase64 }); }; reader.readAsDataURL(file); };
  const finish = async () => { if(busy||drawing.current!==null)return; const isComplete = canCompleteSigning([signatureValue, ...requiredValues], agreed); const error = signingErrorMessage(agreed, isComplete); if (error) { toast.error(error); return; } if (request) { if (mode === "draw" && selectedDrawing) { try { await uploadSignatureMutation.mutateAsync({ token, fileName: adopted==="refined"?"refined-signature.png":"drawn-signature.png", mimeType: "image/png", dataBase64: selectedDrawing.split(",")[1] }); } catch { return; } } completeMutation.mutate({ token, signatureValue, consent: true, useImage: mode !== "type", fieldValues: Object.entries(fieldValues).map(([id, value]) => ({ id: Number(id), value })) }); } };
  return <div className="signing-screen"><header className="signing-header"><span className="signing-brand"><FlowBrand/></span><span>Secure signature request</span><span className="signing-progress">Ready to complete</span></header><main className="signing-content"><section className="signing-document"><div className="signing-page"><span className="eyebrow">FLOWDOCS / CONFIDENTIAL</span><h1>{title}</h1><p>This signature request was securely sent to {signerName}. Review the document and complete every required field.</p>{request?.document.fileUrl ? <div className="signing-source-pdf"><a href={`${request.document.fileUrl}?token=${encodeURIComponent(token)}`} target="_blank" rel="noreferrer">Open original PDF in a new tab</a><iframe src={`${request.document.fileUrl}?token=${encodeURIComponent(token)}`} title="Original document to review before signing" referrerPolicy="no-referrer" /></div> : <div className="prepared-copy"><i /><i /><i /><i /><i /><i /></div>}<h3>Signature required</h3><p>Your signature will be linked to this completion record and timestamped in the document audit trail.</p><div className="signing-inline-field">{mode==="draw"&&selectedDrawing?<img className="signature-artifact-preview" src={selectedDrawing} alt={adopted==="refined"?"Selected refined signature":"Original handwritten signature"}/>:mode==="upload"&&request?.recipient.signatureUrl ? <img className="signature-artifact-preview" src={`${request.recipient.signatureUrl}?token=${encodeURIComponent(token)}`} referrerPolicy="no-referrer" alt="Uploaded signature" /> : <>{signatureValue || "Your full name"}<Signature size={16} /></>}</div><div className="signing-inline-field small-field">{new Date().toLocaleDateString()}<CalendarDays size={16} /></div></div></section><aside className="signature-panel"><div><p className="eyebrow">FINAL STEP</p><h2>Add your signature</h2><p>This signature will be securely attached to this agreement.</p></div><div className="signature-tabs"><button className={mode === "type" ? "selected" : ""} aria-pressed={mode==="type"} disabled={busy} onClick={() => changeMode("type")}>Type</button><button className={mode === "draw" ? "selected" : ""} aria-pressed={mode==="draw"} disabled={busy} onClick={() => changeMode("draw")}>Draw</button><button className={mode === "upload" ? "selected" : ""} aria-pressed={mode==="upload"} disabled={busy} onClick={() => changeMode("upload")}>Upload</button></div>{mode === "type" && <div className="typed-signature"><Input value={signature} disabled={busy} onChange={event => {setSignature(event.target.value);setAgreed(false);}} /><div>{signature || "Your signature"}</div><span>Style: Classic script</span></div>}{mode === "draw" && <div className="draw-signature fd-handwritten-signature">
  <label className="fd-draw-label">Draw your own signature using your mouse, finger or pen.</label>
  <canvas ref={canvasRef} width={640} height={280} aria-label="Handwritten signature drawing pad" style={{touchAction:"none"}} onPointerDown={startDraw} onPointerMove={draw} onPointerUp={stopDraw} onPointerCancel={stopDraw} onLostPointerCapture={stopDraw}/>
  <div className="fd-draw-actions">
    <button type="button" disabled={busy} onClick={clearDrawing}>Clear</button>
    <Button type="button" className="fd-refine-button" disabled={busy||!hasDrawn} onClick={refineDrawing}><Sparkles size={16}/> Refine signature</Button>
  </div>
  {refinedImage&&<section className="fd-refine-comparison" aria-label="Compare your original and refined signatures">
    <h3>Adopt your signature</h3><p>Refinement gently smooths your own strokes. Compare both versions and choose the one you want to use for this document.</p>
    <div role="group" aria-label="Signature version" className="fd-signature-choices">
      <button type="button" className={adopted==="original"?"fd-signature-choice selected":"fd-signature-choice"} aria-pressed={adopted==="original"} disabled={busy} onClick={()=>chooseDrawing("original")}><span>Original {adopted==="original"&&<Check size={14}/>}</span><img src={originalImage} alt="Your original drawn signature"/><small>Keep original</small></button>
      <button type="button" className={adopted==="refined"?"fd-signature-choice selected":"fd-signature-choice"} aria-pressed={adopted==="refined"} disabled={busy} onClick={()=>chooseDrawing("refined")}><span>Refined {adopted==="refined"&&<Check size={14}/>}</span><img src={refinedImage} alt="Your refined drawn signature"/><small>Adopt refined signature</small></button>
    </div>
    <p role="status" className="fd-adopt-status">{adopted==="refined"?"Refined signature selected. Review and consent below to complete.":"Original signature selected. Choose the refined version if you prefer."}</p>
  </section>}
  <small className="fd-draw-privacy">Your drawing is processed in your browser and only the selected signature is uploaded when you complete the document.</small>
</div>}{mode === "upload" && <label className="signature-upload"><ImageUp size={22} /><strong>{uploadSignatureMutation.isPending ? "Uploading signature…" : "Upload signature image"}</strong><span>PNG or JPG, up to 5 MB</span><input type="file" accept="image/png,image/jpeg" onChange={uploadSignatureImage} /></label>}{request?.fields.filter(field => field.fieldType !== "signature").map(field => <label className="signing-extra-field" key={field.id}><span>{accessibleFieldLabel(field.label, field.isRequired)}</span><Input aria-label={accessibleFieldLabel(field.label, field.isRequired)} aria-invalid={field.isRequired && Boolean(agreed) && !fieldValues[field.id] ? "true" : "false"} value={fieldValues[field.id] ?? ""} onChange={event => setFieldValues(current => ({ ...current, [field.id]: event.target.value }))} placeholder={field.fieldType === "date" ? "MM/DD/YYYY" : `Enter ${field.label.toLowerCase()}`} /></label>)}<label className="consent-check"><input type="checkbox" checked={agreed} onChange={event => setAgreed(event.target.checked)} /><span>I agree to use this electronic signature for this document.</span></label><Button className="flow-button flow-button-dark full-width" disabled={completeMutation.isPending || uploadSignatureMutation.isPending} onClick={finish}><Check size={17} /> Complete agreement</Button><p className="secure-note"><Stamp size={14} /> Secured by Flowdocs</p></aside></main></div>;
}
