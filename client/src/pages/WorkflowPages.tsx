import RecipientPdf from "@/components/RecipientPdf";
import { SignatureInvitation, SigningCompletion } from "./ReceivedDocuments";
import { completionDownloadAvailable } from "../../../shared/completionAccess";
import { MAX_DRAFT_SIGNERS, signerColor, signerLabel, resolveDraftSigners, resolveFieldSigner, missingSignerFields } from "../../../shared/draftSigners";
import { SignerPayment } from "./FlowdocsPay";
import { paintSignature, signatureImage, typedSignatureImage } from "@/lib/signatureDrawing";
import { hasSignatureInk, signaturePoint, SIGNATURE_INKS, SIGNATURE_PENS, SIGNATURE_STYLES, type SignatureStroke, type SignatureInk, type SignaturePen, type SignatureStyle } from "../../../shared/signatureStrokes";
import "./signature-refinement.css";
import { FlowBrand } from "@/components/FlowBrand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { canCompleteSigning, sendReadiness } from "../../../shared/flowdocs";
import { accessibleFieldLabel, signingErrorMessage } from "../../../shared/accessibility";
import { hasVerifiedSubscriptionSession, subscriptionGateMessage, subscriptionUpgradePath } from "../../../shared/subscription";
import { ArrowLeft, ArrowRight, CalendarDays, Check, ChevronRight, CircleAlert, FileText, GripVertical, ImageUp, MoreHorizontal, PenLine, Plus, Send, Signature, Sparkles, Stamp, Type, Upload, Undo2, RotateCcw, ShieldCheck } from "lucide-react";
import { ChangeEvent, PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useLocation, useRoute, useSearch } from "wouter";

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
  const search=new URLSearchParams(useSearch());
  const kaiPrepared=search.get("kai")==="1";
  const kaiVersion=kaiPrepared?search.get("kaiVersion")??"prepared":"manual";
  const [previewSigner,setPreviewSigner]=useState(1);
  const [reviewed,setReviewed]=useState(false);
  const [, setLocation] = useLocation();
  const [, params] = useRoute("/send/:id");
  const documentId = Number(params?.id);
  const detailQuery = trpc.documents.detail.useQuery({ id: documentId || 1 }, { enabled: Number.isFinite(documentId), refetchOnMount: kaiPrepared ? "always" : true });
  const initializationKey=`${documentId}:${kaiVersion}`;
  const contactsQuery = trpc.contacts.list.useQuery();
  const [ordered, setOrdered] = useState(true);
  const [message, setMessage] = useState("Hi,\n\nPlease review and sign this agreement when you have a moment. Thank you!");
  const [recipients, setRecipients] = useState<RecipientInput[]>([{ name: "", email: "" }]);
  const [fieldAssignments, setFieldAssignments] = useState<Record<number, number>>({});
  const initializedFor=useRef<string|null>(null);
  const ownerTest = trpc.subscriptions.ownerTest.useQuery();
  const accountSubscription = trpc.subscriptions.status.useQuery(undefined, { retry: false, refetchOnWindowFocus:"always" });
  const trial = trpc.subscriptions.trial.useQuery(undefined,{retry:false,refetchOnWindowFocus:"always"});
  const [subscriptionSessionId] = useState(() => typeof window === "undefined" ? "" : window.sessionStorage.getItem("flowdocs_subscription_session") ?? "");
  const sendMutation = trpc.documents.send.useMutation({ onSuccess: result => { toast.success(result.delivery.mode === "manual" ? "Signing links created. Copy links to share with recipients." : result.delivery.failed ? "Request created. Some emails could not be confirmed; use Resend request or copy the recipient links." : "Signature requests accepted for email delivery."); setLocation(`/documents/${documentId}`); }, onError: error => { if (error.message.includes("subscription")) { toast.error("An active subscription is required before documents can be sent."); setLocation(subscriptionUpgradePath(documentId)); } else toast.error(error.message || "We couldn't send this document."); } });
  const draftSigners=resolveDraftSigners(detailQuery.data?.document.draftSigners,detailQuery.data?.fields??[],detailQuery.data?.recipients??[]);
  useEffect(() => {
    const detail=detailQuery.data;
    // Kai primes this document's cache before changing its preparation token.
    // A direct visit must also finish its fresh fetch before initializing. Later
    // background refetches leave a person's manual edits untouched.
    if(!detail||detail.document.id!==documentId||initializedFor.current===initializationKey||(kaiPrepared&&(detailQuery.isFetching||detailQuery.isError)))return;
    initializedFor.current=initializationKey;
    setReviewed(false);
    const signers=resolveDraftSigners(detail.document.draftSigners,detail.fields,detail.recipients);
    setRecipients(signers.map((_,i)=>{const saved=detail.recipients.find(r=>r.signingOrder===i+1);return {name:saved?.name??"",email:saved?.email??""}}));
    setFieldAssignments(Object.fromEntries(detail.fields.map(f=>[f.id,resolveFieldSigner(f,detail.recipients)])));
    if(detail.document.draftSigners)setOrdered(detail.document.signingMode==="sequential");
  },[documentId,initializationKey,kaiPrepared,detailQuery.data,detailQuery.isFetching,detailQuery.isError]);
  if (!Number.isFinite(documentId)) return <div className="workflow-empty"><Send size={24} /><h1>Choose a prepared document</h1><p>Open a saved draft to configure its recipients and send it for signature.</p><Button className="flow-button flow-button-dark" onClick={() => setLocation("/documents")}>Go to documents</Button></div>;
  const free = ownerTest.data===false && accountSubscription.data?.active===false && trial.data?.eligible ? trial.data : undefined;
  const usage = accountSubscription.data?.active ? accountSubscription.data.usage : null;
  const exhausted = free?.remaining===0;
  const tooMany = !!free && recipients.length>free.recipients;
  const needsPlan = exhausted || tooMany;
  const updateRecipient = (index: number, key: keyof RecipientInput, value: string) => {setReviewed(false);setRecipients(current => current.map((recipient, currentIndex) => currentIndex === index ? { ...recipient, [key]: value } : recipient));};
  const selectContact = (name: string, email: string) => setRecipients(current => [{ name, email }, ...current.slice(1)]);
  const submit = () => { if(kaiPrepared&&(!reviewed||initializedFor.current!==initializationKey)){toast.error("Review the PDF and confirm all signers first.");return;} if(recipients.some(r=>!r.name.trim()||!r.email.trim())){toast.error("Enter a name and email for every signer.");return;} const cleaned = recipients.map((recipient, index) => ({ name: recipient.name.trim(), email: recipient.email.trim(), signingOrder: index + 1 })); const preparedFields = detailQuery.data?.fields ?? []; const assignments = preparedFields.map(field => ({ fieldId: field.id, signingOrder: fieldAssignments[field.id] ?? 1 })); const missing=missingSignerFields(cleaned.length,assignments.map(a=>a.signingOrder)); if(missing.length){toast.error("Assign at least one field to "+missing.map(n=>"Signer "+n).join(", ")+".");return;} const readinessError = sendReadiness({ hasSourcePdf: Boolean(detailQuery.data?.document.fileUrl), fieldCount: preparedFields.length, recipientCount: cleaned.length, assignmentCount: assignments.length }); if (readinessError) { toast.error(readinessError); return; } if (!ownerTest.data && !accountSubscription.data?.active && !trial.data?.remaining && !hasVerifiedSubscriptionSession(subscriptionSessionId)) { toast.message(subscriptionGateMessage(subscriptionSessionId) ?? "Choose a Flowdocs plan before sending your first document."); setLocation(subscriptionUpgradePath(documentId)); return; } sendMutation.mutate({ id: documentId, message, recipients: cleaned, fieldAssignments: assignments, signingMode:ordered?"sequential":"parallel", subscriptionSessionId: accountSubscription.data?.active || trial.data?.remaining ? undefined : subscriptionSessionId || undefined }); };
  return <div className="send-page"><header className="editor-header"><button className="back-link" onClick={() => setLocation(detailQuery.data?.document.fileKey?.includes("/studio-")?`/studio?draft=${documentId}&design=1`:`/prepare/${documentId}`)}><ArrowLeft size={16} /> Prepare</button><div className="editor-title"><strong>Send for signature</strong><span>{detailQuery.data?.document.title ?? "Flowdocs document"}</span></div><div /></header><main className="send-content"><section><p className="eyebrow">{kaiPrepared?"FINAL REVIEW":"STEP 2 OF 2"}</p><h1>{kaiPrepared?"Review and send":"Who needs to sign?"}</h1><p className="send-intro">Set the order, write a brief note, then send your agreement on its way.</p><div className="send-toggle"><button onClick={() => setOrdered(true)} className={ordered ? "selected" : ""}>Sign in order <span>One at a time</span></button><button onClick={() => setOrdered(false)} className={!ordered ? "selected" : ""}>Sign in any order <span>Everyone together</span></button></div>{!kaiPrepared&&contactsQuery.data?.length ? <div className="contact-select-row"><span>Saved contacts</span>{contactsQuery.data.slice(0, 3).map(contact => <button key={contact.id} onClick={() => selectContact(contact.name, contact.email)}>{contact.name}</button>)}</div> : null}<div className="recipient-editor"><div className="recipient-editor-head"><strong>Recipients</strong><button disabled={kaiPrepared||recipients.length>=MAX_DRAFT_SIGNERS} onClick={() => setRecipients(current => [...current, { name: "", email: "" }])}><Plus size={15} /> Add recipient</button></div>{recipients.map((recipient, index) => <div className="recipient-form" key={index}><GripVertical size={17} /><span className="recipient-number" style={{background:signerColor(index+1),color:"white"}} title={signerLabel(index+1,draftSigners)}>{index+1}</span><Input aria-label={signerLabel(index+1,draftSigners)+" name"} readOnly={kaiPrepared} value={recipient.name} onChange={event => updateRecipient(index, "name", event.target.value)} placeholder={signerLabel(index+1,draftSigners)+" name"} /><Input aria-label={signerLabel(index+1,draftSigners)+" email"} value={recipient.email} onChange={event => updateRecipient(index, "email", event.target.value)} placeholder="email@company.com" /><button className="icon-button" aria-label={"Remove signer "+(index+1)} disabled={kaiPrepared||index!==recipients.length-1||recipients.length<=1||Object.values(fieldAssignments).includes(index+1)} onClick={() => setRecipients(current=>current.slice(0,-1))}><MoreHorizontal size={18} /></button></div>)}</div>{detailQuery.data?.fields.length ? <div className="field-assignment-list"><strong>{kaiPrepared?"Fields assigned automatically":"Assign prepared fields"}</strong>{detailQuery.data.fields.map(field => <label key={field.id}><span style={{color:signerColor(fieldAssignments[field.id]??1)}}>{field.label} · Page {field.page} · Signer {fieldAssignments[field.id]??1}</span><select aria-label={"Assign "+field.label+" on page "+field.page+" (field "+field.id+")"} disabled={kaiPrepared} value={fieldAssignments[field.id] ?? 1} onChange={event => setFieldAssignments(current => ({ ...current, [field.id]: Number(event.target.value) }))}>{recipients.map((recipient, index) => <option value={index + 1} key={index}>{signerLabel(index+1,draftSigners)}{recipient.name?" — "+recipient.name:""}</option>)}</select></label>)}</div> : null}{detailQuery.data?.document.fileKey && recipients.length>0 && <details style={{marginBlock:20}}><summary style={{cursor:"pointer",fontWeight:600}}>Preview each signer’s fields</summary><label>Preview for <select style={{padding:10,maxWidth:"100%"}} value={previewSigner} onChange={e=>setPreviewSigner(Number(e.target.value))}>{recipients.map((r,i)=><option key={i} value={i+1}>{r.name||"Signer "+(i+1)}</option>)}</select></label><p>Read-only preview. Select a page to inspect highlighted fields.</p><RecipientPdf key={previewSigner} url={"/api/documents/"+documentId+"/pdf?version=original"} fields={detailQuery.data.fields.filter(f=>(fieldAssignments[f.id]??1)===previewSigner)} missing={0} next={()=>{}} busy={true} values={{}} signatureImage="" signatureValue="Signature" target={null} onChange={()=>{}} onSignature={()=>{}}/></details>}<label className="message-field"><span>Message to recipients <small>Optional</small></span><Textarea value={message} onChange={event => setMessage(event.target.value)} /></label></section><aside className="send-summary"><div className="summary-doc"><span className="document-type-icon"><FileText size={18} /></span><div><strong>{detailQuery.data?.document.title ?? "Flowdocs document"}</strong><p>{detailQuery.data?.document.pageCount ?? 1} {detailQuery.data?.document.pageCount === 1 ? "page" : "pages"} · {detailQuery.data?.fields.length ?? 0} prepared fields</p></div></div><div className="send-summary-copy"><span>DELIVERY</span>{free&&<div role="status" style={{marginBlock:12,padding:12,border:"1px solid currentColor",borderRadius:10}}>
<strong>{free.remaining} of {free.limit} free sends left</strong>
<p>{exhausted?"You’ve used all your free sends. Choose a monthly plan to send again.":tooMany?"Remove extra recipients or upgrade for more than "+free.recipients+" recipients.":"One request uses one send, even with "+free.recipients+" recipients. Free sends do not renew."}</p>
{free.remaining===1&&!tooMany&&<p>This is your last free send. No automatic charge.</p>}
<p>Recipients sign for free.</p>
{!needsPlan&&<a href={subscriptionUpgradePath(documentId)} target="_blank" rel="noopener noreferrer">View plans and upgrade ↗</a>}
</div>}
{usage&&<p role="status">{usage.sent} of {usage.limit} sends used this calendar month · up to {usage.recipients} recipients per request.</p>}<p>{ordered?"Recipients are invited one at a time, in the order above.":"Each recipient receives a private signing link at the same time."}</p></div>{kaiPrepared&&<div className="send-summary-copy"><a href={"/api/documents/"+documentId+"/pdf?version=original"} target="_blank" rel="noopener noreferrer">Review prepared PDF</a><label style={{display:"flex",gap:8,marginTop:10}}><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> I reviewed the agreement, signature fields and exact recipient emails.</label></div>}{needsPlan?<><a className="flow-button flow-button-dark full-width" style={{display:"flex",justifyContent:"center",padding:12,borderRadius:8}} href={subscriptionUpgradePath(documentId)} target="_blank" rel="noopener noreferrer">Upgrade to send ↗</a><p>Plans open in a new tab. Return here after checkout to review and send.</p></>:<Button className="flow-button flow-button-dark full-width" disabled={sendMutation.isPending||accountSubscription.isPending||trial.isPending||ownerTest.isPending||(kaiPrepared&&(!reviewed||initializedFor.current!==initializationKey))} onClick={submit}><Send size={16} /> Send request</Button>}</aside></main></div>;
}

export function SigningPage() {
  const [, params] = useRoute("/sign/:token");
  const token = params?.token ?? "";
  return <SigningRequest key={token} token={token}/>;
}

function SigningRequest({token}: {token:string}) {
  const [, setLocation] = useLocation();
  const isPublicToken = token.length >= 16;
  const signingQuery = trpc.signing.get.useQuery({ token }, { enabled: isPublicToken, refetchInterval: query=>query.state.data?.recipient.status==="signed"&&query.state.data.document.status==="pending"?10000:false });
  const utils = trpc.useUtils();
  const [mode, setMode] = useState<"type" | "draw" | "upload">("type");
  const [signature, setSignature] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [showConsent,setShowConsent] = useState(false);
  const [targetField,setTargetField]=useState<{id:number}|null>(null);
  const consentDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=consentDialog.current;if(showConsent&&dialog&&!dialog.open)dialog.showModal();else if(!showConsent&&dialog?.open)dialog.close();},[showConsent]);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [enteredValues, setFieldValues] = useState<Record<number, string>>({});
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<number|null>(null);
  const strokes = useRef<SignatureStroke[]>([]);
  const [originalImage,setOriginalImage] = useState("");
  const [refinedImage,setRefinedImage] = useState("");
  const [adopted,setAdopted] = useState<"original"|"refined">("original");
  const [ink,setInk]=useState<SignatureInk>("black");
  const [pen,setPen]=useState<SignaturePen>("medium");
  const [typedStyle,setTypedStyle]=useState<SignatureStyle>("classic");
  const [typedPreview,setTypedPreview]=useState("");
  const [uploadedImage,setUploadedImage]=useState<{url:string;name:string;mime:"image/png"|"image/jpeg"}|null>(null);
  const [uploadReading,setUploadReading]=useState(false);
  const [uploadAttempted,setUploadAttempted]=useState(false);
  const uploadRevision=useRef(0);
  const [hasStrokes,setHasStrokes]=useState(false);
  const completeMutation = trpc.signing.complete.useMutation({ onSuccess: () => { toast.success("Signature recorded."); utils.signing.get.invalidate({ token }); }, onError: () => {setShowConsent(false);toast.error("We couldn't complete this signature request.");} });
  const uploadSignatureMutation = trpc.signing.uploadSignature.useMutation({ onSuccess: () => { utils.signing.get.invalidate({ token }); toast.success("Signature image securely uploaded."); }, onError: () => toast.error("Signature image upload failed. Use a PNG or JPG under 5 MB.") });
  useEffect(() => { if (signingQuery.data?.recipient.name) setSignature(signingQuery.data.recipient.name); }, [signingQuery.data?.recipient.name]);
  const busy = completeMutation.isPending || uploadSignatureMutation.isPending || uploadReading;
  const selectedDrawing = adopted === "refined" && refinedImage ? refinedImage : originalImage;
  useEffect(() => { if(mode==="draw"&&canvasRef.current) paintSignature(canvasRef.current,strokes.current,false,{ink,pen}); },[mode,ink,pen]);
  useEffect(()=>{setTypedPreview(typedSignatureImage(signature,typedStyle,ink));},[signature,typedStyle,ink]);
  const invalidateRefinement=()=>{setRefinedImage("");setAdopted("original");setAgreed(false);};
  const startDraw = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas=canvasRef.current;
    if(!canvas||busy||drawing.current!==null||event.button!==0)return;
    if(strokes.current.length>=200){toast.error("Clear the signature before adding more strokes.");return;}
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    drawing.current=event.pointerId;
    invalidateRefinement();
    strokes.current.push([signaturePoint(event.clientX,event.clientY,canvas.getBoundingClientRect())]);setHasStrokes(true);
    paintSignature(canvas,strokes.current,false,{ink,pen});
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
    paintSignature(canvas,strokes.current,false,{ink,pen});
    setHasDrawn(hasSignatureInk(strokes.current));
  };
  const stopDraw=(event:ReactPointerEvent<HTMLCanvasElement>)=>{
    if(drawing.current!==event.pointerId)return;
    if(event.type==="pointerup")draw(event);
    drawing.current=null;
    const validInk=hasSignatureInk(strokes.current);
    setHasDrawn(validInk);
    setOriginalImage(validInk?signatureImage(strokes.current,false,{ink,pen}):"");
    const canvas=canvasRef.current;
    if(canvas?.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
  };
  const clearDrawing=()=>{
    if(busy)return;
    strokes.current=[];drawing.current=null;setHasStrokes(false);
    if(canvasRef.current)paintSignature(canvasRef.current,[]);
    setHasDrawn(false);setOriginalImage("");invalidateRefinement();
  };
  const undoDrawing=()=>{
    if(busy||drawing.current!==null)return;
    strokes.current.pop();
    setHasStrokes(strokes.current.length>0);
    const valid=hasSignatureInk(strokes.current);
    setHasDrawn(valid);setOriginalImage(valid?signatureImage(strokes.current,false,{ink,pen}):"");
    if(canvasRef.current)paintSignature(canvasRef.current,strokes.current,false,{ink,pen});
    invalidateRefinement();
  };
  const changeDrawingOptions=(nextInk:SignatureInk,nextPen:SignaturePen)=>{
    if(busy||drawing.current!==null)return;
    setInk(nextInk);setPen(nextPen);setAgreed(false);
    if(hasSignatureInk(strokes.current)){
      setOriginalImage(signatureImage(strokes.current,false,{ink:nextInk,pen:nextPen}));
      if(refinedImage)setRefinedImage(signatureImage(strokes.current,true,{ink:nextInk,pen:nextPen}));
    }
  };
  const changeMode=(next:"type"|"draw"|"upload")=>{if(busy||drawing.current!==null)return;setMode(next);setAgreed(false);};
  const refineDrawing=()=>{
    if(!hasDrawn||drawing.current!==null||busy)return;
    setOriginalImage(signatureImage(strokes.current,false,{ink,pen}));
    setRefinedImage(signatureImage(strokes.current,true,{ink,pen}));
    setAdopted("original");setAgreed(false);
  };
  const chooseDrawing=(choice:"original"|"refined")=>{
    if(busy||choice==="refined"&&!refinedImage)return;
    setAdopted(choice);setAgreed(false);
  };
  if (signingQuery.isLoading) return <div className="workflow-empty"><Signature size={24} /><h1>Opening secure signature request</h1><p>We are loading the document assigned to you.</p></div>;
  if (!isPublicToken || signingQuery.isError || signingQuery.data === null) return <div className="workflow-empty"><CircleAlert size={24} /><h1>This signing link is unavailable</h1><p>It may have expired, been completed, or no longer be active.</p><a href="/received" className="fd-receipt-secondary">Retrieve a completed agreement</a></div>;
  const request = signingQuery.data;
  if (request?.recipient.status === "signed") return <SigningCompletion complete={request.document.status==="completed"} download={request.document.status==="completed"&&request.document.completionKey&&completionDownloadAvailable(request.document.completedAt)?"/api/completed/"+encodeURIComponent(token)+"/pdf":null}><SignerPayment token={token} signed={true}/></SigningCompletion>;
  const title = request?.document.title ?? "Freelance services agreement";
  const signerName = request?.recipient.name ?? "Harper Cole";
  const signatureValue = mode === "draw" ? (hasDrawn && selectedDrawing ? (adopted==="refined"?"Refined handwritten signature":"Drawn signature") : "") : mode === "upload" ? ((uploadedImage || (!uploadAttempted&&request?.recipient.signatureKey)) ? "Uploaded signature" : "") : (typedPreview?signature.trim():"");
  const fieldValues = {...enteredValues};
  const automaticDate=(f:{fieldType:string;label:string})=>f.fieldType==="date" && /^date signed$/i.test(f.label.trim());
  for(const field of request?.fields??[]) if(automaticDate(field)) fieldValues[field.id]=new Date().toLocaleDateString("en-US",{timeZone:"UTC",month:"2-digit",day:"2-digit",year:"numeric"});
  const requiredValues = request?.fields.filter(field => field.isRequired && field.fieldType !== "signature").map(field => fieldValues[field.id] ?? "") ?? [];
  const uploadSignatureImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file=event.target.files?.[0];
    if(!file||busy)return;
    setAgreed(false);setUploadedImage(null);setUploadAttempted(true);
    if(!["image/png","image/jpeg"].includes(file.type)||file.size>5_000_000){toast.error("Please select a PNG or JPG under 5 MB.");return;}
    setUploadReading(true);
    const version=++uploadRevision.current;
    const reader=new FileReader();
    const fail=()=>{if(version===uploadRevision.current){setUploadReading(false);toast.error("Could not read this signature image.");}};
    reader.onerror=fail;
    reader.onload=()=>{
      if(version!==uploadRevision.current)return;
      const url=String(reader.result);
      const img=new Image();
      img.onerror=fail;
      img.onload=()=>{if(version===uploadRevision.current){setUploadedImage({url,name:file.name,mime:file.type as "image/png"|"image/jpeg"});setUploadReading(false);}};
      img.src=url;
    };
    reader.readAsDataURL(file);
  };
  const missingFields = (request?.fields ?? []).filter(field=>field.isRequired && (field.fieldType==="signature" ? !signatureValue : !(fieldValues[field.id]??"").trim()));
  const goToNextField = () => {
    const field = missingFields[0];
    if (!field) return;
    const signatureField = field.fieldType === "signature";
    const overlay = document.getElementById("pdf-signing-field-" + field.id);
    if (!signatureField && overlay?.getClientRects().length && getComputedStyle(overlay).visibility === "visible") {
      overlay.scrollIntoView({block:"center",inline:"nearest"});
      overlay.focus({preventScroll:true});
      return;
    }
    setTargetField(signatureField ? null : {id:field.id});
    const panel = document.getElementById(signatureField ? "signature-methods" : "signing-field-" + field.id);
    panel?.scrollIntoView({block:"center"});
    panel?.querySelector<HTMLElement>("input,select,button")?.focus({preventScroll:true});
  };
  const openConsent=()=>{if(busy)return;const error=signingErrorMessage(agreed,canCompleteSigning([signatureValue,...requiredValues],agreed));if(error){toast.error(error);goToNextField();return;}setShowConsent(true);};
  const finish = async () => {
    if(busy||drawing.current!==null)return;
    const isComplete=canCompleteSigning([signatureValue,...requiredValues],agreed);
    const error=signingErrorMessage(agreed,isComplete);
    if(error){toast.error(error);return;}
    if(!request)return;
    const image=mode==="draw"&&selectedDrawing?{url:selectedDrawing,name:adopted==="refined"?"refined-signature.png":"drawn-signature.png",mime:"image/png" as const}:mode==="type"&&typedPreview?{url:typedPreview,name:"typed-signature.png",mime:"image/png" as const}:mode==="upload"?uploadedImage:null;
    if(image){
      try{await uploadSignatureMutation.mutateAsync({token,fileName:image.name,mimeType:image.mime,dataBase64:image.url.split(",")[1]});}catch{return;}
    }
    completeMutation.mutate({token,signatureValue,consent:true,useImage:!!image||mode==="upload",fieldValues:Object.entries(fieldValues).map(([id,value])=>({id:Number(id),value}))});
  };
  const previewImage=mode==="draw"?selectedDrawing:mode==="type"?typedPreview:uploadedImage?.url|| (!uploadAttempted&&request?.recipient.signatureUrl?request.recipient.signatureUrl+"?token="+encodeURIComponent(token):"");
  return <div className="signing-screen"><header className="signing-header"><span className="signing-brand"><FlowBrand/></span><span>Secure signature request</span><span className="signing-progress" aria-live="polite">{missingFields.length ? `${missingFields.length} required fields remaining` : "Fields ready · Review and consent below"}</span></header><main className="signing-content"><section className="signing-document"><div className="signing-page"><span className="eyebrow">FLOWDOCS / CONFIDENTIAL</span><h1>{title}</h1><p>This signature request was securely sent to {signerName}. Review the document and complete every required field.</p>{request?.document.fileUrl ? <RecipientPdf missing={missingFields.length} next={goToNextField} url={`${request.document.fileUrl}?token=${encodeURIComponent(token)}`} fields={request.fields} values={fieldValues} signatureImage={previewImage} signatureValue={signatureValue} busy={busy} target={targetField} onChange={(id,value)=>{setAgreed(false);setFieldValues(current=>({...current,[id]:value}));}} onSignature={()=>{const el=document.getElementById("signature-methods");el?.scrollIntoView({block:"center",behavior:"smooth"});el?.querySelector<HTMLElement>("button")?.focus({preventScroll:true});}}/> : <div className="prepared-copy"><i /><i /><i /><i /><i /><i /></div>}<h3>Signature required</h3><p>Your signature will be linked to this completion record and timestamped in the document audit trail.</p><div className="signing-inline-field">{previewImage?<img className="signature-artifact-preview" src={previewImage} referrerPolicy="no-referrer" alt={mode==="draw"&&adopted==="refined"?"Selected refined signature":"Selected signature preview"}/>:<>{signatureValue || "Your full name"}<Signature size={16}/></>}</div><div className="signing-inline-field small-field">{new Date().toLocaleDateString()}<CalendarDays size={16} /></div></div></section><aside className="signature-panel fd-signature-studio"><div className="fd-studio-heading"><p className="eyebrow"><ShieldCheck size={14}/> FLOWDOCS SIGNATURE SUITE</p><h2>Review your signature</h2><p>Check your name and signature below. You can also draw or upload your own.</p></div><div id="signature-methods" className="signature-tabs fd-studio-methods"><button className={mode === "type" ? "selected" : ""} aria-pressed={mode==="type"} disabled={busy} onClick={() => changeMode("type")}><Type size={19}/><strong>Type</strong><small>Choose a style</small></button><button className={mode === "draw" ? "selected" : ""} aria-pressed={mode==="draw"} disabled={busy} onClick={() => changeMode("draw")}><PenLine size={19}/><strong>Draw</strong><small>By hand</small></button><button className={mode === "upload" ? "selected" : ""} aria-pressed={mode==="upload"} disabled={busy} onClick={() => changeMode("upload")}><ImageUp size={19}/><strong>Upload</strong><small>Own image</small></button></div>{mode!=="upload"&&<div className="fd-studio-toolbar"><div role="group" aria-label="Ink color" className="fd-ink-options"><span>Ink</span>{SIGNATURE_INKS.map(item=><button key={item.id} type="button" aria-label={item.name} title={item.name} aria-pressed={ink===item.id} disabled={busy} className={ink===item.id?"selected":""} onClick={()=>changeDrawingOptions(item.id,pen)}><i style={{background:item.color}}/></button>)}</div>{mode==="draw"&&<div role="group" aria-label="Pen thickness" className="fd-pen-options"><span>Pen</span>{SIGNATURE_PENS.map(item=><button key={item.id} type="button" disabled={busy} aria-pressed={pen===item.id} className={pen===item.id?"selected":""} onClick={()=>changeDrawingOptions(ink,item.id)}>{item.name}</button>)}</div>}</div>}{mode === "type" && <div className="typed-signature fd-studio-typed">
  <label className="fd-studio-label" htmlFor="signature-name">Your signature name</label>
  <Input id="signature-name" value={signature} maxLength={120} disabled={busy} onChange={event=>{setSignature(event.target.value);setAgreed(false);}}/>
  <details><summary style={{cursor:"pointer",paddingBlock:10}}>Change signature style</summary>
  <div role="group" aria-label="Signature styles" className="fd-studio-styles">{SIGNATURE_STYLES.map(style=><button key={style.id} type="button" disabled={busy} className={typedStyle===style.id?"selected":""} aria-pressed={typedStyle===style.id} onClick={()=>{setTypedStyle(style.id);setAgreed(false);}}><span style={{fontFamily:style.family,fontStyle:"italic",fontSize:21}} aria-hidden="true">Aa</span><small>{style.name}</small></button>)}</div></details>
  <div className="fd-studio-preview">{typedPreview?<img src={typedPreview} alt="Your selected typed signature"/>:<span>Enter your name to preview</span>}</div>
</div>}{mode === "draw" && <div className="draw-signature fd-handwritten-signature">
  <label className="fd-draw-label">Draw your own signature using your mouse, finger or pen.</label>
  <canvas ref={canvasRef} width={640} height={280} aria-label="Handwritten signature drawing pad" style={{touchAction:"none"}} onPointerDown={startDraw} onPointerMove={draw} onPointerUp={stopDraw} onPointerCancel={stopDraw} onLostPointerCapture={stopDraw}/>
  <div className="fd-draw-actions">
    <div className="fd-draw-edit-buttons"><button type="button" disabled={busy||!hasStrokes} onClick={undoDrawing}><Undo2 size={15}/> Undo</button><button type="button" disabled={busy||!hasStrokes} onClick={clearDrawing}><RotateCcw size={14}/> Clear</button></div>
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
</div>}{mode === "upload" && <div className="fd-upload-studio"><label className="signature-upload"><ImageUp size={25}/><strong>{uploadReading?"Reading signature…":uploadedImage?"Replace signature image":"Upload your signature"}</strong><span>PNG or JPG · up to 5 MB · use only your own signature</span><input type="file" disabled={busy} accept="image/png,image/jpeg" onChange={uploadSignatureImage}/></label>{previewImage&&<div className="fd-studio-preview"><img src={previewImage} alt="Your uploaded signature preview" referrerPolicy="no-referrer"/></div>}<p className="fd-draw-privacy">Review your image before completing. New uploads stay in this browser until you consent and complete the agreement.</p></div>}{request?.fields.filter(field => field.fieldType !== "signature").map(field => <label id={"signing-field-"+field.id} className="signing-extra-field" key={field.id}><span>{accessibleFieldLabel(field.label, field.isRequired)}</span>{field.fieldType==="text"&&field.label==="Checkbox"?<select aria-label={accessibleFieldLabel(field.label,field.isRequired)} className="h-10 w-full rounded-md border px-3" value={fieldValues[field.id]??""} onChange={event=>setFieldValues(current=>({...current,[field.id]:event.target.value}))}><option value="">Choose an answer</option><option value="Yes">Yes — checked</option><option value="No">No — unchecked</option></select>:<Input readOnly={automaticDate(field)} title={automaticDate(field)?"Set automatically at signing (UTC)":undefined} type={field.fieldType==="text"&&field.label==="Email"?"email":field.fieldType==="text"&&field.label==="Number field"?"number":"text"} aria-label={accessibleFieldLabel(field.label, field.isRequired)} aria-invalid={field.isRequired && Boolean(agreed) && !fieldValues[field.id] ? "true" : "false"} value={fieldValues[field.id] ?? ""} onChange={event => setFieldValues(current => ({ ...current, [field.id]: event.target.value }))} placeholder={field.fieldType === "date" ? "MM/DD/YYYY" : `Enter ${field.label.toLowerCase()}`} />}</label>)}<SignerPayment token={token} signed={false}/><div className="fd-studio-confirm"><p><ShieldCheck size={17}/> Your selection is private until you complete.</p><label className="consent-check"><input type="checkbox" disabled={busy} checked={agreed} onChange={event => setAgreed(event.target.checked)} /><span>I agree to use this electronic signature for this document.</span></label></div>{missingFields.length>0&&<Button variant="outline" className="full-width" type="button" disabled={busy} onClick={goToNextField}>Next required field <ArrowRight size={16}/></Button>}<Button className="flow-button flow-button-dark full-width fd-studio-complete" disabled={busy} onClick={openConsent}><Check size={17} /> Review and sign</Button><SignatureInvitation/><p className="secure-note"><Stamp size={14} /> Secured by Flowdocs</p></aside></main><dialog ref={consentDialog} aria-labelledby="fd-consent-title" onCancel={event=>{event.preventDefault();if(!busy)setShowConsent(false);}} style={{width:"min(92vw,460px)",padding:28,borderRadius:20,border:"1px solid #d9e4f3",background:"white",color:"#12263f",margin:"auto",boxShadow:"0 20px 80px #12263f44"}}><ShieldCheck size={28}/><h2 id="fd-consent-title" style={{fontSize:23,fontWeight:700,margin:"12px 0"}}>Ready to make it official?</h2><p>Submit your electronic signature for <strong>{title}</strong>.</p><p style={{margin:"12px 0",fontSize:14}}>By selecting I Agree &amp; Sign, you confirm your intent to sign this document electronically. Review our <a href="/terms" target="_blank" rel="noopener noreferrer" style={{textDecoration:"underline"}}>Terms</a> and <a href="/privacy" target="_blank" rel="noopener noreferrer" style={{textDecoration:"underline"}}>Privacy Policy</a>.</p><div style={{display:"flex",gap:12,flexWrap:"wrap",justifyContent:"flex-end",marginTop:20}}><Button variant="outline" disabled={busy} onClick={()=>setShowConsent(false)}>Go back</Button><Button disabled={busy} onClick={finish}>{busy?"Submitting…":"I Agree & Sign"}</Button></div></dialog></div>;
}
