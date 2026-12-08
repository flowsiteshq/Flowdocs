import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { ArrowLeft, ArrowRight, CalendarDays, ChevronRight, CircleAlert, FileText, PenLine, Plus, Signature, Type, Upload } from "lucide-react";
import { ChangeEvent, PointerEvent, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useLocation, useRoute } from "wouter";

const tools = [
  { type: "signature" as const, label: "Signature", icon: Signature },
  { type: "initials" as const, label: "Initials", icon: PenLine },
  { type: "date" as const, label: "Date signed", icon: CalendarDays },
  { type: "text" as const, label: "Text field", icon: Type },
];

type FieldTool = (typeof tools)[number];
type PlacedField = FieldTool & { x: number; y: number; page: number };

export default function InteractivePreparePage() {
  const [, setLocation] = useLocation();
  const [, params] = useRoute("/prepare/:id");
  const documentId = Number(params?.id);
  const detailQuery = trpc.documents.detail.useQuery({ id: documentId || 1 }, { enabled: Number.isFinite(documentId) });
  const utils = trpc.useUtils();
  const [fields, setFields] = useState<PlacedField[]>([]);
  const [page, setPage] = useState(1);
  const [fileName, setFileName] = useState("Upload a document.pdf");
  const canvasRef = useRef<HTMLDivElement>(null);
  const activeField = useRef<number | null>(null);
  const uploadMutation = trpc.documents.attachFile.useMutation({ onSuccess: () => { setPage(1); utils.documents.detail.invalidate({ id: documentId }); toast.success("PDF securely uploaded to this document."); }, onError: () => toast.error("PDF upload failed. Please try a file smaller than 20 MB.") });
  const fieldsMutation = trpc.documents.fields.useMutation({ onSuccess: () => { utils.documents.detail.invalidate({ id: documentId }); setLocation(`/send/${documentId}`); }, onError: () => toast.error("Your prepared fields could not be saved.") });
  const templateMutation = trpc.templates.create.useMutation({ onSuccess: () => toast.success("Document saved as a reusable template.") });

  useEffect(() => {
    if (detailQuery.data?.document) setFileName(detailQuery.data.document.title);
    if (detailQuery.data?.fields.length) {
      setFields(detailQuery.data.fields.flatMap(field => {
        const tool = tools.find(candidate => candidate.type === field.fieldType);
        return tool ? [{ ...tool, x: field.x, y: field.y, page: field.page }] : [];
      }));
    }
  }, [detailQuery.data]);

  if (!Number.isFinite(documentId)) return <div className="editor-screen"><header className="editor-header"><button className="back-link" onClick={() => setLocation("/documents")}><ArrowLeft size={16} /> Documents</button><div className="editor-title"><strong>Select a draft to prepare</strong></div><div /></header><div className="workflow-empty"><FileText size={24} /><h1>Start with a document draft</h1><p>Create a draft from the Documents page, then upload a PDF and prepare its fields.</p><Button className="flow-button flow-button-dark" onClick={() => setLocation("/documents")}>Go to documents</Button></div></div>;

  const addField = (tool: FieldTool) => {
    const index = fields.length;
    setFields(current => [...current, { ...tool, page, x: 30 + (index % 2) * 32, y: 47 + (index % 4) * 9 }]);
    toast.success(`${tool.label} added. Drag it into place.`);
  };
  const moveActiveField = (event: PointerEvent<HTMLDivElement>) => {
    const index = activeField.current;
    if (index === null || !canvasRef.current) return;
    const bounds = canvasRef.current.getBoundingClientRect();
    const x = Math.round(Math.max(3, Math.min(78, ((event.clientX - bounds.left) / bounds.width) * 100)));
    const y = Math.round(Math.max(3, Math.min(90, ((event.clientY - bounds.top) / bounds.height) * 100)));
    setFields(current => current.map((field, fieldIndex) => fieldIndex === index ? { ...field, x, y } : field));
  };
  const uploadFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.type !== "application/pdf") { toast.error("Please upload a PDF document."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const dataBase64 = String(reader.result).split(",")[1];
      if (dataBase64) uploadMutation.mutate({ id: documentId, fileName: file.name, mimeType: "application/pdf", dataBase64 });
    };
    reader.readAsDataURL(file);
    setFileName(file.name);
  };
  const continueToSend = () => {
    if (!detailQuery.data?.document.fileUrl) { toast.error("Attach a source PDF before continuing to recipients."); return; }
    if (!fields.length) { toast.error("Add at least one required field before continuing."); return; }
    fieldsMutation.mutate({ id: documentId, fields: fields.map(field => ({ fieldType: field.type, label: field.label, isRequired: true, page: field.page, x: field.x, y: field.y, width: 130, height: 35 })) });
  };

  return <div className="editor-screen"><header className="editor-header"><button className="back-link" onClick={() => setLocation("/documents")}><ArrowLeft size={16} /> Documents</button><div className="editor-title"><strong>{fileName}</strong><span>{detailQuery.data?.document.fileUrl ? "PDF preview ready · draft saved" : "Attach a PDF to unlock recipient routing"}</span></div><div><Button variant="outline" onClick={() => templateMutation.mutate({ name: detailQuery.data?.document.title ?? "Flowdocs template", sourceDocumentId: documentId })}>Save as template</Button><Button className="flow-button flow-button-dark" disabled={fieldsMutation.isPending || !detailQuery.data?.document.fileUrl || !fields.length} onClick={continueToSend}>Continue <ArrowRight size={16} /></Button></div></header><div className="editor-body"><aside className="field-toolbox"><p className="eyebrow">ADD FIELDS</p><span className="field-recipient"><span className="avatar-chip">?</span> Assign recipients next <ChevronRight size={14} /></span>{tools.map(tool => <button key={tool.type} onClick={() => addField(tool)}><tool.icon size={17} /><span>{tool.label}</span><Plus size={14} /></button>)}<label className="upload-replace"><Upload size={15} /> {uploadMutation.isPending ? "Uploading…" : "Attach or replace PDF"}<input type="file" accept="application/pdf" onChange={uploadFile} /></label></aside><main className="document-canvas-wrap"><div className="canvas-meta"><label>Page <select aria-label="PDF page navigation" value={page} onChange={e=>setPage(Number(e.target.value))}>{Array.from({length:detailQuery.data?.document.pageCount ?? 1},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select> of {detailQuery.data?.document.pageCount ?? 1}</label><span>Drag fields to position</span></div><div ref={canvasRef} className="prepared-document interactive-document" onPointerMove={moveActiveField} onPointerUp={() => { activeField.current = null; }} onPointerCancel={() => { activeField.current = null; }}>{detailQuery.data?.document.fileUrl ? <iframe className="pdf-canvas-preview" src={detailQuery.data.document.fileUrl + "#page=" + page + "&toolbar=0&navpanes=0"} title="Uploaded PDF preview" /> : <div className="prepared-placeholder"><div className="prepared-doc-header"><span>FLOWDOCS / PREPARED</span><span>Secure draft</span></div><h1>{detailQuery.data?.document.title ?? "Your agreement"}</h1><p>Attach a PDF from the field panel, then drag the fields recipients must complete onto the document.</p><div className="prepared-copy"><i /><i /><i /><i /><i /></div><div className="prepared-section"><strong>Signature fields</strong><p>Fields remain positioned exactly where you place them.</p></div></div>}{fields.map((field, index) => field.page === page && <button className={`placed-field placed-field-${field.type}`} key={`${field.type}-${index}`} style={{ top: `${field.y}%`, left: `${field.x}%` }} onPointerDown={event => { activeField.current = index; event.currentTarget.setPointerCapture(event.pointerId); event.stopPropagation(); }} onPointerUp={() => { activeField.current = null; }}><field.icon size={15} /> {field.label}</button>)}</div></main><aside className="editor-side"><p className="eyebrow">PREPARATION</p><div className="editor-side-note"><CircleAlert size={16} /><p>{detailQuery.data?.document.fileUrl ? "PDF preview is rendered below your draggable field layout." : "Upload a PDF and add at least one field to unlock recipient routing."}</p></div><label className="page-control">Page <select aria-label="PDF page" value={page} onChange={e=>setPage(Number(e.target.value))}>{Array.from({length:detailQuery.data?.document.pageCount ?? 1},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select></label></aside></div></div>;
}
