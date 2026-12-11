import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { ArrowRight, BookOpen, FilePenLine, FileText, Heading2, List, Save, Upload, Sparkles, Eye, Download, X, Signature, PenLine, CalendarDays, Stamp, Image as ImageIcon, Type, User, SquareCheck, Building2, Mail, BriefcaseBusiness, Hash } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { STUDIO_TEMPLATES } from "../../../shared/studioTemplates";
import { createTemplateFill,renderTemplateFill,inferTemplateFill,autofillTemplate,remainingTemplateMarkers,type TemplateFill } from "../../../shared/studioTemplateFill";
import TemplateFillForm from "@/components/TemplateFillForm";
import KaiStudioComposer from "@/components/KaiStudioComposer";
import {applyKaiTemplate,kaiSuggestedRoles,type KaiStudioTemplate,type KaiStudioDocument} from "../../../shared/kaiStudio";
import {type DraftSigner} from "../../../shared/draftSigners";
import { studioTemplateFields, templateReplacementNeedsConfirmation } from "../../../shared/studioEditorState";
import { importWordText } from "@/lib/importWord";
import { toast } from "sonner";
import "./document-studio.css";
import { DocumentPlacementEditor } from "./InteractivePreparePage";
import * as Dialog from "@radix-ui/react-dialog";
type StudioTemplate = typeof STUDIO_TEMPLATES[number];
const PdfPreview = lazy(() => import("./DocumentViewerPage").then(m => ({default:m.PdfViewer})));

export default function DocumentStudio(){
  const search=useSearch();
  const params=new URLSearchParams(search),id=Number(params.get("draft"));
  if(params.get("design")==="1"&&Number.isSafeInteger(id)&&id>0)return <div className="fd-studio"><header className="fd-studio-hero"><div><span>FLOWDOCS DOCUMENT STUDIO</span><h1>Design your document</h1><p>Place, resize and arrange signing fields and company branding on the actual PDF.</p></div><FilePenLine size={46}/></header><DocumentPlacementEditor key={id} documentId={id} inStudio/></div>;
  return <Editor key={search} search={search}/>;
}
function Editor({search}:{search:string}){
  const params=new URLSearchParams(search), id=Number(params.get("draft")), draftId=Number.isSafeInteger(id)&&id>0?id:undefined;
  const workflow=params.get("kai")??"", validWorkflow=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workflow);
  const selected=STUDIO_TEMPLATES.find(t=>t.id===params.get("template"))??STUDIO_TEMPLATES[0];
  const [,navigate]=useLocation();
  const detail=trpc.studio.detail.useQuery({id:draftId??1},{enabled:!!draftId,retry:false});
  const kai=trpc.kai.workflow.useQuery({workflowId:validWorkflow?workflow:"00000000-0000-4000-8000-000000000000"},{enabled:validWorkflow,retry:false});
  const workspace=trpc.workspace.preferences.useQuery(undefined,{retry:false});
  const brand=trpc.brandKit.get.useQuery(undefined,{retry:false});
  const contacts=trpc.contacts.list.useQuery();
  const company=workspace.data?.organizationName||brand.data?.companyName||"";
  const [fill,setFill]=useState<TemplateFill|null>(()=>createTemplateFill(selected.id));
  const [title,setTitle]=useState(selected.id==="blank"?"":selected.title),[body,setBody]=useState<string>(()=>fill?renderTemplateFill(fill):selected.body);
  const [templateBaseline,setTemplateBaseline]=useState(()=>({title:selected.id==="blank"?"":selected.title,body:fill?renderTemplateFill(fill):selected.body}));
  const [suggestedSigners,setSuggestedSigners]=useState<DraftSigner[]|undefined>();
  const [pendingKai,setPendingKai]=useState<KaiStudioTemplate|KaiStudioDocument|null>(null);
  const [pendingTemplate,setPendingTemplate]=useState<StudioTemplate|null>(null);
  const templateButton=useRef<HTMLButtonElement|null>(null);
  const [initialized,setInitialized]=useState(false),[importing,setImporting]=useState(false);
  const previewButton=useRef<HTMLButtonElement>(null),input=useRef<HTMLTextAreaElement>(null),file=useRef<HTMLInputElement>(null),utils=trpc.useUtils();
  const [preview,setPreview]=useState<{url:string;title:string;body:string;pages:number}|null>(null);
  const previewMutation=trpc.studio.preview.useMutation({onError:e=>toast.error(e.message)});
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview.url)},[preview]);
  const openPreview=async()=>{
    try{const result=await previewMutation.mutateAsync({title,body});
      const bytes=Uint8Array.from(atob(result.base64),c=>c.charCodeAt(0));
      setPreview({url:URL.createObjectURL(new Blob([bytes],{type:"application/pdf"})),title,body,pages:result.pageCount});
    }catch{}
  };
  const save=trpc.studio.save.useMutation({onError:e=>toast.error(e.message)});
  useEffect(()=>{
    if(initialized||draftId&&!detail.data||validWorkflow&&!kai.data)return;
    if(detail.data){
      const prior=detail.data.templateFill??inferTemplateFill(detail.data.title,detail.data.body);
      const nextBody=prior?.mode==="guided"?renderTemplateFill(prior):detail.data.body;
      setFill(prior);setTitle(detail.data.title);setBody(nextBody);setTemplateBaseline({title:detail.data.title,body:nextBody});
    }
    if(validWorkflow&&kai.data?.mode==="draft"&&kai.data.output){setFill(null);setBody(kai.data.output);if(!detail.data)setTitle("Agreement draft");}
    setInitialized(true);
  },[initialized,detail.data,kai.data,draftId,validWorkflow]);
  useEffect(()=>{
    // Initial autofill is a baseline, not a manual edit. Never replace answers.
    if(!initialized||draftId||validWorkflow||!company||!fill||fill.mode!=="guided"||body!==templateBaseline.body||title!==templateBaseline.title)return;
    const next=autofillTemplate(fill,{company}),rendered=renderTemplateFill(next);
    if(rendered!==body){setFill(next);setBody(rendered);setTemplateBaseline({title,body:rendered});}
  },[company,initialized,draftId,validWorkflow,fill,body,title,templateBaseline]);
  const missingMarkers=remainingTemplateMarkers(body,fill?.templateId);
  const incomplete=missingMarkers.length>0;
  const updateFill=(next:TemplateFill)=>{setFill(next);setBody(renderTemplateFill(next));};
  const openManual=()=>{if(fill)setFill({...fill,mode:"manual"});};
  const resumeFill=()=>{if(!fill)return;const next=body===renderTemplateFill(fill)?{...fill,mode:"guided" as const}:createTemplateFill(fill.templateId,body);if(next)updateFill(next);else toast.info("This document has no remaining template placeholders.");};
  const locked=!!draftId&&(detail.isError||detail.data?.hasPdf&&!detail.data.editable);
  const loading=(!!draftId&&detail.isLoading)||(validWorkflow&&kai.isLoading);
  const loadTemplate=(template:StudioTemplate)=>{
    const next=studioTemplateFields(template);
    const form=createTemplateFill(template.id),populated=form?autofillTemplate(form,{company}):null;
    const rendered=populated?renderTemplateFill(populated):next.body;
    setSuggestedSigners(undefined);setFill(populated);setTitle(next.title);setBody(rendered);setTemplateBaseline({title:next.title,body:rendered});
  };
  const applyTemplate=(template:StudioTemplate)=>{
    if(fill?.templateId===template.id&&fill.mode==="guided")return;
    const next=studioTemplateFields(template);
    if(templateReplacementNeedsConfirmation({title,body},templateBaseline,next)){
      setPendingTemplate(template);return;
    }
    loadTemplate(template);
  };
  const kaiPlanFields=(plan:KaiStudioTemplate|KaiStudioDocument)=>{
    const nextFill=plan.kind==="template"?applyKaiTemplate(plan,company):null;
    return {title:plan.title,body:nextFill?renderTemplateFill(nextFill):plan.kind==="document"?plan.reply:"",fill:nextFill};
  };
  const loadKaiPlan=(plan:KaiStudioTemplate|KaiStudioDocument)=>{
    const next=kaiPlanFields(plan);
    setFill(next.fill);setTitle(next.title);setBody(next.body);setSuggestedSigners(kaiSuggestedRoles(plan));
    toast.success(plan.kind==="template"?"Template populated. Review the details before designing.":"Custom draft loaded. Review all wording before designing.");
  };
  const applyKaiPlan=(plan:KaiStudioTemplate|KaiStudioDocument)=>{
    const next=kaiPlanFields(plan);
    if(templateReplacementNeedsConfirmation({title,body},templateBaseline,next)){setPendingKai(plan);return;}
    loadKaiPlan(plan);
  };
  const insert=(prefix:string)=>{const el=input.current;if(!el)return;const at=el.selectionStart;const start=body.lastIndexOf("\n",at-1)+1;setBody(body.slice(0,start)+prefix+body.slice(start));el.focus()};
  const importFile=async(selectedFile:File)=>{if(body.trim()&&!window.confirm("Replace the current editor text with the imported text?"))return;setImporting(true);try{const text=selectedFile.name.toLowerCase().endsWith(".txt")?(await (selectedFile.size<=240000?selectedFile.text():Promise.reject(new Error("Text file too large.")))):await importWordText(selectedFile);if(typeof text!=="string"||!text.trim()||text.length>60000)throw new Error("Import requires text under 60,000 characters.");setSuggestedSigners(undefined);setFill(null);setBody(text);if(!title)setTitle(selectedFile.name.replace(/\.[^.]+$/,"").slice(0,255));toast.success("Text imported. Review formatting before preparing.")}catch(e){toast.error(e instanceof Error?e.message:"Unable to import file")}finally{setImporting(false);if(file.current)file.current.value=""}};
  const submit=async(prepare:boolean)=>{
    if(!title.trim()||!body.trim())return;
    if(prepare&&incomplete){toast.error("Complete the remaining template information before placing signing fields.");return;}
    if(draftId&&detail.data?.hasPdf&&title.trim()===detail.data.title&&body.trim()===detail.data.body){if(prepare)navigate("/studio?draft="+draftId+"&design=1");else toast.success("Draft already saved.");return;}
    if(detail.data?.hasPdf&&!window.confirm("Updating the document regenerates the PDF and clears existing signing fields and custom artwork. Continue?"))return;
    try{const result=await save.mutateAsync({id:draftId,title,body,templateFill:fill,prepare,suggestedSigners:!draftId?suggestedSigners:undefined});void utils.documents.list.invalidate();void utils.documents.detail.invalidate({id:result.id});void utils.studio.detail.invalidate({id:result.id});toast.success("Draft and PDF saved.");navigate(prepare?"/studio?draft="+result.id+"&design=1":"/studio?draft="+result.id)}catch{}
  };
  return <div className="fd-studio"><header className="fd-studio-hero"><div><span>FLOWDOCS DOCUMENT STUDIO</span><h1>Write. Prepare. Sign.</h1><p>Create a document from scratch, import Word text, or bring a Kai draft to life.</p><Link href="/settings/branding" className="inline-flex mt-3 items-center gap-2 text-white text-sm font-semibold">Manage logo & company seal <ArrowRight size={15}/></Link></div><FilePenLine size={46}/></header>
    {!locked&&!loading&&<KaiStudioComposer draftId={draftId} disabled={save.isPending||importing} onApply={applyKaiPlan}/>}
    {!locked&&!loading&&<section className="fd-studio-card fd-studio-insert"><div><span className="fd-studio-step">STEP 2 · DESIGN & SIGNING FIELDS</span><h2>Make your document ready to sign</h2><p>Complete your document information first, then place signer fields directly on your PDF.</p></div><div className="fd-studio-insert-tools">{[{icon:Signature,label:"Signature"},{icon:PenLine,label:"Initials"},{icon:CalendarDays,label:"Date"},{icon:Stamp,label:"Company seal"},{icon:ImageIcon,label:"Company logo"},{icon:Type,label:"Text field"},{icon:User,label:"Full name"},{icon:SquareCheck,label:"Checkbox"},{icon:Building2,label:"Company name"},{icon:Mail,label:"Email"},{icon:BriefcaseBusiness,label:"Job title"},{icon:Hash,label:"Number"}].map(({icon:Icon,label})=><span key={label}><Icon size={17}/>{label}</span>)}</div><button className="fd-studio-design-button" disabled={!title.trim()||!body.trim()||incomplete||save.isPending||importing} onClick={()=>void submit(true)}>{save.isPending?"Saving draft…":"Open design canvas"}<ArrowRight size={17}/></button></section>}
    {locked?<section className="fd-studio-card"><h2>This draft cannot be edited in Studio</h2><p>Uploaded PDFs remain untouched. Start a new Studio document or prepare the existing PDF.</p><Link href="/studio">New Studio document</Link>{draftId&&<Link href={"/prepare/"+draftId}>Prepare existing PDF</Link>}</section>:loading?<section className="fd-studio-card">Loading document…</section>:<div className="fd-studio-grid">
      <aside className="fd-studio-card fd-studio-library"><h2><BookOpen size={20}/> Starter library</h2><p>Choose a template and complete its guided form.</p>{STUDIO_TEMPLATES.map(t=><button key={t.id} aria-pressed={fill?.templateId===t.id} disabled={save.isPending||importing} onClick={e=>{templateButton.current=e.currentTarget;applyTemplate(t)}}><span>{t.category}</span><strong>{t.title}</strong><small>{t.description}</small></button>)}<Link href="/templates">My saved templates <ArrowRight size={15}/></Link></aside>
      <section className="fd-studio-card fd-studio-editor"><div className="fd-studio-toolbar"><h2><FileText size={20}/> Editor</h2><button onClick={()=>file.current?.click()} disabled={importing||save.isPending}><Upload size={16}/>{importing?"Importing…":"Import Word / text"}</button><input ref={file} type="file" hidden accept=".docx,.txt" onChange={e=>{const f=e.target.files?.[0];if(f)void importFile(f)}}/></div>
      {suggestedSigners&&<p className="fd-fill-complete">{suggestedSigners.length} suggested signer{suggestedSigners.length===1?"":"s"}: {suggestedSigners.map(s=>s.role).join(", ")}. {draftId?"Existing signer routing is preserved.":"Roles will be prefilled in the design canvas."}</p>}<label>Document title<input value={title} maxLength={255} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Service agreement" disabled={save.isPending}/></label>
      {fill?.mode==="guided"?<TemplateFillForm key={fill.templateId} form={fill} onChange={updateFill} onManual={openManual} company={company} contacts={contacts.data??[]} disabled={save.isPending||importing}/>:<>
      {fill&&<div className="fd-fill-manual-note"><span>Manual editing mode. Your existing text is preserved.</span><button type="button" onClick={resumeFill}>Resume guided fill</button></div>}
      <div className="fd-studio-format"><button title="Format line as heading" onClick={()=>insert("## ")}><Heading2 size={18}/> Heading</button><button title="Format line as a bullet" onClick={()=>insert("- ")}><List size={18}/> Bullet</button><Link href="/kai"><Sparkles size={16}/> Draft with Kai</Link></div>
      <label>Document text<textarea ref={input} value={body} maxLength={60000} onChange={e=>setBody(e.target.value)} disabled={save.isPending} placeholder="Enter the agreement text. Start a line with ## for a section heading."/></label></>}
      {incomplete&&<p className="fd-fill-incomplete">{missingMarkers.length} template section{missingMarkers.length===1?"":"s"} still contain placeholder information. Complete them before designing.</p>}
      <p className="fd-studio-note">{body.length.toLocaleString()} / 60,000 characters · Word import retains text and headings, not complex formatting, charts or embedded objects. Review your PDF before sending.</p>
      {validWorkflow&&kai.isError&&<p role="alert">Kai draft unavailable. You can paste your text manually.</p>}
      {detail.data?.fieldCount? <p className="fd-studio-note">Changes regenerate the PDF and require you to place signing fields again.</p>:null}
      <div className="fd-studio-actions"><button disabled={!title.trim()||!body.trim()||save.isPending||importing} onClick={()=>void submit(false)}><Save size={17}/> Save draft</button><button className="primary" disabled={!title.trim()||!body.trim()||incomplete||save.isPending||importing} onClick={()=>void submit(true)}>{save.isPending?"Saving…":"Save & design document"} <ArrowRight size={17}/></button></div></section>
      <section className="fd-studio-card fd-studio-preview"><div className="fd-studio-toolbar"><h2><Eye size={19}/> Document preview</h2><button ref={previewButton} disabled={!title.trim()||!body.trim()||previewMutation.isPending} onClick={()=>void openPreview()}>{previewMutation.isPending?"Rendering…":"Preview PDF"}</button></div><div className="fd-studio-paper"><div className="fd-studio-paper-kicker"><span/> DOCUMENT</div><h2>{title||"Your document"}</h2>{body.split("\n").map((line,i)=>/^#{1,3}\s/.test(line)?<h3 key={i}>{line.replace(/^#{1,3}\s+/,"")}</h3>:<p key={i} className={missingMarkers.some(m=>line.includes(m))?"fd-studio-paper-markers":undefined}>{line.replace(/^[-*]\s+/,"• ")||"\u00a0"}</p>)}</div><p className="fd-studio-note">Text layout preview. Select Preview PDF to see the exact, paginated document before saving.</p></section>
    </div>}
    <Dialog.Root open={!!pendingKai} onOpenChange={open=>{if(!open)setPendingKai(null)}}>
      {pendingKai&&<Dialog.Portal><Dialog.Overlay className="fd-studio-switch-overlay"/><Dialog.Content className="fd-studio-switch-dialog">
        <Dialog.Title>Replace your unsaved changes?</Dialog.Title><Dialog.Description>Loading Kai's suggested document replaces your current unsaved text. Your previously saved documents stay unchanged until you save.</Dialog.Description><div className="fd-studio-switch-actions"><Dialog.Close>Keep editing</Dialog.Close><button className="primary" onClick={()=>{loadKaiPlan(pendingKai);setPendingKai(null)}}>Use Kai's document</button></div>
      </Dialog.Content></Dialog.Portal>}
    </Dialog.Root>
    <Dialog.Root open={!!pendingTemplate} onOpenChange={open=>{if(!open)setPendingTemplate(null)}}>
      {pendingTemplate&&<Dialog.Portal><Dialog.Overlay className="fd-studio-switch-overlay"/><Dialog.Content className="fd-studio-switch-dialog" onCloseAutoFocus={e=>{e.preventDefault();templateButton.current?.focus()}}>
        <Dialog.Title>Replace your unsaved changes?</Dialog.Title>
        <Dialog.Description>Opening {pendingTemplate.title} will replace the changes you've made in this editor. Your previously saved documents won't be changed.</Dialog.Description>
        <div className="fd-studio-switch-actions"><Dialog.Close>Keep editing</Dialog.Close><button className="primary" onClick={()=>{loadTemplate(pendingTemplate);setPendingTemplate(null)}}>Replace with template</button></div>
      </Dialog.Content></Dialog.Portal>}
    </Dialog.Root>
    <Dialog.Root open={!!preview} onOpenChange={open=>{if(!open)setPreview(null)}}>
    {preview&&<Dialog.Portal><Dialog.Overlay className="fd-studio-pdf-overlay"/><Dialog.Content aria-describedby={undefined} className="fd-studio-pdf-modal" onCloseAutoFocus={e=>{e.preventDefault();previewButton.current?.focus()}}>
      <div className="fd-studio-pdf-header"><div><Dialog.Title>PDF preview</Dialog.Title><p>{preview.pages} page{preview.pages===1?"":"s"} · {preview.title!==title||preview.body!==body?"Earlier draft — refresh preview":"Current document layout"}</p></div>
      <a href={preview.url} download={(preview.title||"FlowDocs")+".pdf"}><Download size={16}/> Download preview</a><Dialog.Close aria-label="Close PDF preview"><X size={22}/></Dialog.Close></div>
      <Suspense fallback={<p>Loading preview…</p>}><PdfPreview key={preview.url} url={preview.url}/></Suspense>
    </Dialog.Content></Dialog.Portal>}</Dialog.Root>
  </div>
}
