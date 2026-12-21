
import { DocumentPaymentTerms } from "./FlowdocsPay";
import { REMINDER_LIMIT,REMINDER_INTERVAL_DAYS } from "../../../shared/reminders";
import { STUDIO_TEMPLATES } from "../../../shared/studioTemplates";
import { useAuth } from "@/_core/hooks/useAuth";

import { kaiResumePath } from "@/lib/kaiResume";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { statusLabel, deliverableRecipients } from "../../../shared/flowdocs";
import { ArrowLeft, CheckCircle2, Download, FileText, Sparkles, FilePenLine, Mail, Plus, Send, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import SigningQrDialog from "@/components/SigningQrDialog";
import WorkspacePersonForm, { type WorkspacePersonInput } from "@/components/WorkspacePersonForm";
import { useLocation, useRoute, useSearch } from "wouter";
import "./document-detail-preview.css";
import { documentFilterFromSearch, documentFilterPath, type DocumentFilter } from "../../../shared/documentFilters";

const loadDocumentReader = () => import("./DocumentViewerPage").then(module => ({ default: module.DocumentReader }));
const InlineDocumentReader = lazy(loadDocumentReader);

function StatusBadge({ status }: { status: "draft" | "pending" | "completed" | "declined" | "void" }) {
  const style = status === "pending" ? "status-waiting" : status === "completed" ? "status-completed" : status === "declined" || status === "void" ? "status-declined" : "status-draft";
  return <span className={`status-pill ${style}`}>{statusLabel(status)}</span>;
}

function DataState({ type, message }: { type: "loading" | "empty" | "error"; message: string }) {
  const title = type === "loading" ? "Retrieving workspace records" : type === "error" ? "Workspace record unavailable" : "No agreement records to display";
  const label = type === "loading" ? "WORKSPACE ACTIVITY" : type === "error" ? "ACTION REQUIRED" : "AGREEMENT OPERATIONS";
  return <div className={`data-state data-state-${type}`}><div className="data-state-document"><FileText size={22} /><span>{type === "error" ? "!" : type === "loading" ? "…" : "+"}</span></div><div><small>{label}</small><h3>{title}</h3><p>{message}</p></div></div>;
}

export { default as OverviewDashboard } from "./DashboardOverview";

export function PersistedDocumentsPage() {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const documentsQuery = trpc.documents.list.useQuery();
  const filter = documentFilterFromSearch(useSearch());
  const setFilter = (next: DocumentFilter) => setLocation(documentFilterPath(next));
  const visibleDocuments = documentsQuery.data?.filter(document => filter === "all" || document.status === filter) ?? [];
  const counts = { draft: documentsQuery.data?.filter(document => document.status === "draft").length ?? 0, pending: documentsQuery.data?.filter(document => document.status === "pending").length ?? 0, completed: documentsQuery.data?.filter(document => document.status === "completed").length ?? 0, declined: documentsQuery.data?.filter(document => document.status === "declined").length ?? 0, void: documentsQuery.data?.filter(document => document.status === "void").length ?? 0 };
  return <div className="page-stack compact-page"><div className="page-header"><div><p className="eyebrow">DOCUMENTS</p><h1>All documents</h1><p>Your documents and their current signature status.</p></div><Button className="flow-button flow-button-dark" onClick={() => setLocation("/create")}><Plus size={17} /> New document</Button></div><div className="segmented-control"><button className={filter === "all" ? "selected" : ""} aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All <span>{documentsQuery.data?.length ?? 0}</span></button><button className={filter === "draft" ? "selected" : ""} aria-pressed={filter === "draft"} onClick={() => setFilter("draft")}>Drafts <span>{counts.draft}</span></button><button className={filter === "pending" ? "selected" : ""} aria-pressed={filter === "pending"} onClick={() => setFilter("pending")}>Pending <span>{counts.pending}</span></button><button className={filter === "completed" ? "selected" : ""} aria-pressed={filter === "completed"} onClick={() => setFilter("completed")}>Completed <span>{counts.completed}</span></button><button className={filter === "declined" ? "selected" : ""} aria-pressed={filter === "declined"} onClick={() => setFilter("declined")}>Declined <span>{counts.declined}</span></button><button className={filter === "void" ? "selected" : ""} aria-pressed={filter === "void"} onClick={() => setFilter("void")}>Voided <span>{counts.void}</span></button></div><section className="panel document-list-panel">{documentsQuery.isLoading ? <DataState type="loading" message="Loading your documents…" /> : documentsQuery.isError ? <DataState type="error" message="Your documents could not be loaded. Refresh to try again." /> : documentsQuery.data?.length ? visibleDocuments.length ? <div className="document-table">{visibleDocuments.map(document => <button className="document-row" key={document.id} onClick={() => setLocation(`/documents/${document.id}`)}><span className="document-type-icon"><FileText size={18} /></span><span className="document-primary"><strong>{document.title}</strong><small>{document.recipients[0]?.email ?? "No recipient added yet"}</small></span><span className="document-updated">Updated {new Date(document.updatedAt).toLocaleDateString()}</span><StatusBadge status={document.status} /><span /></button>)}</div> : <DataState type="empty" message="No documents match this status." /> : <DataState type="empty" message="No documents yet. Create a draft to start your first signing workflow." />}</section></div>;
}

export function PersistedTemplatesPage() {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const templatesQuery = trpc.templates.list.useQuery();
  const createMutation = trpc.templates.create.useMutation({ onSuccess: () => { utils.templates.list.invalidate(); toast.success("Template saved to your library."); }, onError: () => toast.error("Template could not be saved.") });
  const useMutation = trpc.templates.use.useMutation({ onSuccess: document => { utils.documents.list.invalidate(); if (document) { toast.success("New draft created from template."); setLocation(`/prepare/${document.id}`); } } });
  const createTemplate = () => { const name = window.prompt("Name this reusable template"); if (name?.trim()) createMutation.mutate({ name: name.trim() }); };
  return <div className="page-stack compact-page"><div className="page-header"><div><p className="eyebrow">TEMPLATES</p><h1>Reusable foundations</h1><p>Start from a professional outline or reuse your saved field layouts.</p></div><Button className="flow-button flow-button-dark" onClick={createTemplate}><Plus size={17} /> Create template</Button></div><section className="template-data-grid">{STUDIO_TEMPLATES.filter(t=>t.id!=="blank").map(t=><article className="persisted-template-card" key={t.id}><span className="template-document-glyph"><FileText size={20}/></span><p className="eyebrow">{t.category.toUpperCase()} · STARTER OUTLINE</p><h2>{t.title}</h2><p>{t.description}</p><button onClick={()=>setLocation("/studio?template="+t.id)}>Customize in Studio <span>→</span></button></article>)}</section><h2>My saved templates</h2><section className="template-data-grid">{templatesQuery.isLoading ? <DataState type="loading" message="Loading your template library…" /> : templatesQuery.isError ? <DataState type="error" message="Templates could not be loaded." /> : templatesQuery.data?.length ? templatesQuery.data.map(template => <article className="persisted-template-card" key={template.id}><span className="template-document-glyph"><FileText size={20} /></span><p className="eyebrow">SAVED TEMPLATE</p><h2>{template.name}</h2><p>{template.description ?? "Prepared fields and document settings ready to reuse."}</p><button onClick={() => useMutation.mutate({ id: template.id })}>Use template <span>→</span></button></article>) : <DataState type="empty" message="No templates yet. Save a prepared document to reuse its field layout." />}</section></div>;
}

export function PersistedContactsPage() {
  const utils = trpc.useUtils();
  const contactsQuery = trpc.contacts.list.useQuery();
  const [formOpen, setFormOpen] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const createMutation = trpc.contacts.create.useMutation();
  const closeForm = () => { setFormOpen(false); requestAnimationFrame(() => addButton.current?.focus()); };
  const addContact = async (input: WorkspacePersonInput) => { const created = await createMutation.mutateAsync(input); if (!created) throw new Error("Contact not saved"); void utils.contacts.list.invalidate(); toast.success("Contact added."); closeForm(); };
  return <div className="page-stack compact-page"><div className="page-header"><div><p className="eyebrow">CONTACTS</p><h1>Your trusted people</h1><p>Save frequent recipients and add them quickly to a signing route.</p></div><Button className="flow-button flow-button-dark" ref={addButton} aria-expanded={formOpen} aria-controls={formOpen ? "new-contact-form" : undefined} onClick={()=>setFormOpen(true)}><Plus size={17} /> Add contact</Button></div>{formOpen&&<WorkspacePersonForm kind="contact" onCancel={closeForm} onSave={addContact}/>}<section className="panel contact-list">{contactsQuery.isLoading ? <DataState type="loading" message="Loading your contacts…" /> : contactsQuery.isError ? <DataState type="error" message="Contacts could not be loaded." /> : contactsQuery.data?.length ? contactsQuery.data.map(contact => <div className="contact-row" key={contact.id}><span className="avatar-chip large">{contact.name.slice(0, 2).toUpperCase()}</span><div className="contact-person"><strong>{contact.name}</strong><p>{contact.email}</p></div><div className="contact-company">{contact.company ?? "—"}</div><div className="contact-signed">Ready to send</div><span /></div>) : <DataState type="empty" message="No saved contacts yet. Add a recipient you work with often." />}</section></div>;
}

export { default as PersistedTeamPage } from "./TeamPage";

export function PersistedDocumentDetailPage() {
  const [, setLocation] = useLocation();
  const [, params] = useRoute("/documents/:id");
  const documentId = Number(params?.id);
  const utils = trpc.useUtils();
  const detailQuery = trpc.documents.detail.useQuery({ id: documentId || 1 }, { enabled: Number.isFinite(documentId) });
  // Start loading the PDF renderer while the document metadata is being retrieved.
  useEffect(() => { void loadDocumentReader().catch(() => {}); }, []);
  const voidMutation = trpc.documents.void.useMutation({ onSuccess: () => { utils.documents.detail.invalidate({ id: documentId }); utils.documents.list.invalidate(); toast.success("Document voided."); } });
  const resendMutation = trpc.documents.resend.useMutation({ onSuccess: result => { utils.documents.detail.invalidate({ id: documentId }); toast.success(result.delivery.mode === "manual" ? "Email delivery not configured. Copy the recipient links below." : result.delivery.failed ? "Some emails could not be confirmed. Copy the recipient links or retry shortly." : "Signature reminders accepted for email delivery."); }, onError: error => toast.error(error.message || "The request could not be resent. Your document is still available.") });
  if (!Number.isFinite(documentId)) return <div className="page-stack compact-page"><button className="back-link" onClick={() => setLocation("/documents")}><ArrowLeft size={16} /> Back to documents</button><DataState type="error" message="This document link is not valid." /></div>;
  if (detailQuery.isLoading) return <DataState type="loading" message="Loading the document record…" />;
  if (!detailQuery.data) return <div className="page-stack compact-page"><button className="back-link" onClick={() => setLocation("/documents")}><ArrowLeft size={16} /> Back to documents</button><DataState type="empty" message="This document was not found in your workspace." /></div>;
  const { document, recipients, events } = detailQuery.data;
  const signingToken = recipients[0]?.signingToken;
  const mobileSigners=new Set(deliverableRecipients(recipients,document.signingMode).map(r=>r.id));
  return <div className="page-stack compact-page"><button className="back-link" onClick={() => setLocation("/documents")}><ArrowLeft size={16} /> Back to documents</button><div className="detail-title-row"><div><div className="detail-kicker"><span className="document-type-icon"><FileText size={18} /></span><span>Flowdocs document</span></div><h1>{document.title}</h1><p>Created {new Date(document.createdAt).toLocaleString()}</p></div><div className="flex flex-wrap items-center gap-3"><StatusBadge status={document.status} /></div></div>{document.status==="draft"&&<section aria-label="Draft options" className="rounded-2xl border border-blue-100 bg-white p-5">
    <h2 className="text-lg font-semibold">What would you like to do with this document?</h2>
    <div className="mt-3 grid gap-3" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,225px),1fr))"}}>
    {[
      ...(document.fileKey?[{label:"Fill it myself",description:"Type answers, sign and download a copy without emailing it.",path:"/prepare/"+documentId+"?mode=fill",Icon:FilePenLine}]:[]),
      {label:document.fileKey?"Prepare for signatures":"Attach a PDF",description:"Open the editor, add signers and place fields. Review before sending.",path:"/prepare/"+documentId,Icon:UsersRound},
      ...(!document.fileKey||document.fileKey.includes("/studio-")?[{label:"Edit in Document Studio",description:"Continue writing and formatting this draft.",path:"/studio?draft="+documentId,Icon:FileText}]:[]),
      {label:"Continue with Kai",description:"Get help preparing this draft with the AI assistant.",path:kaiResumePath(documentId),Icon:Sparkles}
    ].map(({label,description,path,Icon})=><button key={label} type="button" onClick={()=>setLocation(path)} className="flex flex-col gap-1 rounded-xl border border-blue-200 bg-blue-50 p-4 text-left hover:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-600">
      <span className="flex w-full items-center gap-2 font-semibold text-blue-800"><Icon size={18}/>{label}<span aria-hidden="true" className="ml-auto">→</span></span>
      <span className="text-sm text-slate-600">{description}</span>
    </button>)}
    </div></section>}<div className="detail-layout fd-document-detail-layout"><div className="detail-main">{(document.fileKey || document.completionKey) ? <Suspense fallback={<div className="panel fd-inline-preview-loading" role="status"><FileText size={30}/> Opening document preview…</div>}><InlineDocumentReader key={documentId + ":" + Boolean(document.completionKey)} id={documentId} title={document.title} hasOriginal={!!document.fileKey} hasSigned={!!document.completionKey} embedded/></Suspense> : <section className="panel fd-inline-preview-empty"><FileText size={24}/><div><strong>No PDF saved yet</strong><p>Prepare or save a PDF to see it here.</p></div></section>}{document.message ? <section className="sender-message"><p className="eyebrow">MESSAGE TO RECIPIENTS</p><p>{document.message}</p></section> : null}<section className="panel recipients-panel"><div className="panel-heading"><div><p className="eyebrow">RECIPIENTS</p><h2>Signing route</h2></div></div>{recipients.length ? recipients.map(recipient => <div className="recipient-card" key={recipient.id}><span className="recipient-number">{recipient.signingOrder}</span><span className="avatar-chip large">{recipient.name.slice(0, 2).toUpperCase()}</span><div><strong>{recipient.name}</strong><p>{recipient.email}</p></div><span className={`status-pill ${recipient.status === "signed" ? "status-completed" : recipient.status === "declined" ? "status-declined" : "status-waiting"}`}>{recipient.status}</span>{document.status === "pending" && recipient.status !== "signed" && <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(new URL("/sign/" + recipient.signingToken, window.location.origin).href).then(() => toast.success("Signing link copied. Share it only with this recipient.")).catch(() => toast.error("Unable to copy the signing link."))}>Copy link</Button>}{document.status==="pending"&&mobileSigners.has(recipient.id)&&<SigningQrDialog name={recipient.name} token={recipient.signingToken}/>}</div>) : <DataState type="empty" message="No recipients configured." />}</section><section className="panel activity-panel"><div className="panel-heading"><div><p className="eyebrow">AUDIT TRAIL</p><h2>Activity</h2></div></div>{events.length ? events.map(event => <div className="activity-row" key={event.id}><span className="activity-dot" /><div><strong>{event.detail}</strong><p>{event.actorName}</p></div><time>{new Date(event.createdAt).toLocaleString()}</time></div>) : <DataState type="empty" message="Activity will appear as this document moves." />}</section></div><aside className="detail-side"><DocumentPaymentTerms id={documentId} documentStatus={document.status}/>{document.status==="pending"&&<DocumentReminders id={documentId}/>} {document.status==="completed"&&<CompletionDelivery id={documentId}/>} <section className="panel activity-panel"><div className="panel-heading"><div><p className="eyebrow">DOCUMENT ACTIONS</p><h2>Manage document</h2></div></div>{document.status === "pending" ? <Button variant="outline" className="full-width action-button" onClick={() => resendMutation.mutate({ id: documentId })}><Send size={15} /> Resend request</Button> : null}{signingToken && document.status === "pending" ? <Button variant="outline" className="full-width action-button" onClick={() => setLocation(`/sign/${signingToken}`)}><CheckCircle2 size={15} /> Open signing view</Button> : null}{document.fileKey ? <a className="download-document-link" href={`/api/documents/${documentId}/pdf?version=original&download=1`} download><Download size={15} /> Download source PDF</a> : null}{document.completionKey ? <a className="download-document-link" href={`/api/documents/${documentId}/pdf?version=signed&download=1`} download><Download size={15} /> Download signed PDF</a> : null}{document.status === "draft" || document.status === "pending" ? <Button variant="outline" className="full-width action-button action-danger" onClick={() => voidMutation.mutate({ id: documentId })}><Mail size={15} /> Void document</Button> : null}</section></aside></div></div>;
}

function DocumentReminders({id}:{id:number}){
  const query=trpc.reminders.status.useQuery({id});
  const utils=trpc.useUtils();
  const mutation=trpc.reminders.configure.useMutation({onSuccess:()=>{void utils.reminders.status.invalidate({id});toast.success("Reminder preferences saved.")},onError:e=>toast.error(e.message)});
  return <section className="panel activity-panel"><div className="panel-heading"><div><p className="eyebrow">AUTOMATION</p><h2>Signature reminders</h2></div></div><p className="text-sm">Opt in to email outstanding recipients every {REMINDER_INTERVAL_DAYS} days, up to {REMINDER_LIMIT} attempts. Reminders stop after completion or when disabled.</p>{query.isError?<p>Reminder status unavailable.</p>:query.data?<><p className="text-sm">{query.data.attempts} of {REMINDER_LIMIT} attempts used{query.data.enabled&&query.data.nextAt? " · Next check " + new Date(query.data.nextAt).toLocaleDateString():""}</p><Button variant="outline" disabled={mutation.isPending||!query.data.enabled&&query.data.attempts>=REMINDER_LIMIT} onClick={()=>mutation.mutate({id,enabled:!query.data!.enabled})}>{query.data.enabled?"Turn off reminders":query.data.attempts>=REMINDER_LIMIT?"Reminder limit reached":"Enable reminders"}</Button></>:<p>Loading…</p>}</section>;
}

function CompletionDelivery({id}:{id:number}){
  const utils=trpc.useUtils();
  const status=trpc.documents.completionDelivery.useQuery({id},{refetchInterval:query=>query.state.data?.some(row=>row.state==="queued")?3000:false});
  const send=trpc.documents.sendCompletionCopies.useMutation({onSuccess:()=>{void utils.documents.completionDelivery.invalidate({id});toast.success("Completion emails queued. Recipients with an existing confirmation will not receive duplicates.");},onError:e=>toast.error(e.message)});
  return <section className="panel activity-panel"><div className="panel-heading"><div><p className="eyebrow">COMPLETION</p><h2>Signed copies</h2></div></div><p className="text-sm">A completed copy is available for every signer. Email links expire 72 hours after completion; verified recipients can still retrieve their copies.</p>{status.isLoading?<p>Checking delivery…</p>:status.isError?<p>Delivery status unavailable.</p>:status.data?.length?<div className="space-y-2 my-3">{status.data.map(row=><div key={row.email} className="text-sm"><strong className="break-all">{row.email}</strong><p>{row.state==="sent"?"Email accepted":row.state==="queued"?"Queued for delivery":"Delivery failed — retrieve via verified email"}</p></div>)}</div>:<p className="text-sm my-3">No completion email has been queued yet.</p>}<Button variant="outline" className="full-width action-button" disabled={send.isPending||status.isLoading||!!status.data?.length} onClick={()=>send.mutate({id})}><Send size={15}/> {send.isPending?"Queuing…":"Send completed copies"}</Button></section>
}
