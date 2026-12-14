import { workspaceDraftScope } from "@/lib/workspaceSelection";
import { useKaiConcierge } from "@/components/KaiConciergeProvider";
import { WaiverDesigner } from "./WaiverSuite";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { ArrowRight, ArrowLeft, BookOpen, FilePenLine, FileText, Heading2, List, Save, Upload, Sparkles, Eye, Download, X, Check, Search, ChevronRight } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { STUDIO_TEMPLATES } from "../../../shared/studioTemplates";
import { createTemplateFill,renderTemplateFill,inferTemplateFill,autofillTemplate,remainingTemplateMarkers,missingTemplateAnswers,expandedTemplateFill,type TemplateFill } from "../../../shared/studioTemplateFill";
import TemplateFillForm from "@/components/TemplateFillForm";
import KaiStudioComposer,{recoverKaiNotes} from "@/components/KaiStudioComposer";
import {useAuth} from "@/_core/hooks/useAuth";
import StudioStateReview from "@/components/StudioStateReview";
import {addJurisdictionTerms,readJurisdictionTerms,categoryForTemplate,type StateCode,type ReviewCategory,type JurisdictionTerms} from "../../../shared/jurisdictionReview";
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

function StudioSteps({active}:{active:1|2|3}){
  return <nav className="fd-studio-steps" aria-label="Document preparation progress">{["Create","Complete details","Place fields","Review & send"].map((step,i)=><div key={step} aria-current={i+1===active?"step":undefined} className={`fd-studio-progress-step ${i+1===active?"is-current":i+1<active?"is-complete":""}`}><span>{i+1<active?<Check size={14}/>:i+1}</span><strong>{step}</strong>{i<3&&<ChevronRight size={15} className="fd-studio-step-chevron"/>}</div>)}</nav>;
}
function StudioHeading({title,description,active}:{title:string;description:string;active:1|2|3}){
  return <div className="fd-studio-heading"><div className="fd-studio-heading-copy"><span>DOCUMENT STUDIO</span><h1>{title}</h1><p>{description}</p></div><StudioSteps active={active}/></div>;
}
export default function DocumentStudio(){
  const search=useSearch();
  const concierge=useKaiConcierge();
  const [,navigate]=useLocation();
  const bridged=useRef("");
  const params=new URLSearchParams(search),id=Number(params.get("draft"));
  const workflow=params.get("kai")??"";
  const waiver=params.get("mode")==="waiver";
  const placementId=!waiver&&params.get("design")==="1"&&Number.isSafeInteger(id)&&id>0?id:null;
  // Only minimize on entry. Reopening Kai must survive chat and editor updates.
  useLayoutEffect(()=>{
    if(placementId!==null) concierge.minimize();
  },[placementId]);
  useEffect(()=>{
    if(waiver||concierge.loading||concierge.busy||!concierge.session||params.has("template")||params.get("new")==="1")return;
    const session=concierge.session;
    const explicitDraft=Number.isSafeInteger(id)&&id>0;
    const explicitWorkflow=/^[0-9a-f-]{36}$/i.test(workflow);
    const key=search+":"+session.id;
    if(bridged.current===key)return;
    if(explicitDraft&&session.documentId!==id){bridged.current=key;void concierge.resume({documentId:id});return;}
    if(explicitWorkflow&&session.workflowId!==workflow){bridged.current=key;void concierge.resume({workflowId:workflow});return;}
    if(!explicitDraft&&session.mode==="draft"){
      bridged.current=key;
      if(session.documentId){navigate("/studio?draft="+session.documentId);return;}
      if(session.body.trim()){void concierge.navigateToStudio();return;}
      if(session.messages.length||session.input.trim())concierge.open();
    }
  },[search,id,workflow,waiver,concierge.loading,concierge.busy,concierge.session?.id,concierge.session?.documentId,concierge.session?.body]);
  if(params.get("mode")==="waiver"){const waiverId=Number(params.get("id"));return <WaiverDesigner key={search} id={Number.isSafeInteger(waiverId)&&waiverId>0?waiverId:undefined}/>;}
  if(placementId!==null)return <div className="fd-studio fd-studio-focused"><StudioHeading title="Place signing fields" description="Arrange signer fields, logos and seals on your document." active={3}/><DocumentPlacementEditor key={id} documentId={id} inStudio/></div>;
  return <Editor key={search} search={search}/>;
}
function Editor({search}:{search:string}){
  const concierge=useKaiConcierge();
  const params=new URLSearchParams(search), id=Number(params.get("draft")), draftId=Number.isSafeInteger(id)&&id>0?id:undefined;
  const workflow=params.get("kai")??"", validWorkflow=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workflow);
  const selected=STUDIO_TEMPLATES.find(t=>t.id===params.get("template"))??STUDIO_TEMPLATES[0];
  const [,navigate]=useLocation();
  const {user}=useAuth();
  const [stage,setStage]=useState<"create"|"details">(()=>draftId||validWorkflow||params.has("template")?"details":"create");
  const stageTop=useRef<HTMLDivElement>(null);
  useEffect(()=>{stageTop.current?.scrollIntoView({block:"start",behavior:"instant"});},[stage]);
  const [startMethod,setStartMethod]=useState<"kai"|"templates">("kai");
  const [templateSearch,setTemplateSearch]=useState("");
  const [askKaiSignal,setAskKaiSignal]=useState(0);
  const [jurisdictionState,setJurisdictionState]=useState<StateCode|undefined>();
  const [reviewCategory,setReviewCategory]=useState<ReviewCategory>("general");
  const [hasEnteredEditor,setHasEnteredEditor]=useState(()=>Boolean(draftId||validWorkflow||params.has("template")));
  const enterDetails=()=>{setHasEnteredEditor(true);setStage("details");};
  const chooseSource=(method:"kai"|"templates")=>{setStartMethod(method);setStage("create");if(method==="kai")concierge.open();};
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
  const [pendingKai,setPendingKai]=useState<{plan:KaiStudioTemplate|KaiStudioDocument;notes:string[]}|null>(null);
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
  const waiverDraft=trpc.waivers.save.useMutation({onError:e=>toast.error(e.message),onSuccess:result=>{toast.success("Copied into a private waiver draft");navigate("/studio?mode=waiver&id="+result.id)}});
  const save=trpc.studio.save.useMutation({onError:e=>toast.error(e.message)});
  useEffect(()=>{
    if(initialized||draftId&&!detail.data||validWorkflow&&!kai.data)return;
    if(detail.data){
      const prior=detail.data.templateFill??inferTemplateFill(detail.data.title,detail.data.body);
      const nextBody=prior?.mode==="guided"?renderTemplateFill(prior):detail.data.body;
      setFill(prior);setJurisdictionState(prior?.jurisdictionState??prior?.jurisdictionTerms?.state??readJurisdictionTerms(nextBody)?.state);setTitle(detail.data.title);setBody(nextBody);setTemplateBaseline({title:detail.data.title,body:nextBody});
    }
    if(validWorkflow&&kai.data?.mode==="draft"&&kai.data.output){setFill(null);setBody(kai.data.output);if(!detail.data)setTitle("Agreement draft");}
    setInitialized(true);
  },[initialized,detail.data,kai.data,draftId,validWorkflow]);
  const currentConcierge=concierge.session;
  const conciergeLinked=!!currentConcierge&&(currentConcierge.documentId===draftId&&!!draftId||validWorkflow&&currentConcierge.workflowId===workflow);
  const newerKaiDraft=!!(conciergeLinked&&currentConcierge?.body&&currentConcierge.body!==body);
  const localEdits=title!==templateBaseline.title||body!==templateBaseline.body;
  const loadConciergeDraft=()=>{
    if(!currentConcierge?.body)return;
    const nextTitle=currentConcierge.title||title||"Kai document";
    setFill(null);setTitle(nextTitle);setBody(currentConcierge.body);setTemplateBaseline({title:nextTitle,body:currentConcierge.body});setHasEnteredEditor(true);setStage("details");
  };
  useEffect(()=>{
    if(!initialized||!conciergeLinked||!currentConcierge?.body||localEdits||save.isPending)return;
    if(currentConcierge.body!==body||currentConcierge.title&&currentConcierge.title!==title)loadConciergeDraft();
  },[initialized,conciergeLinked,currentConcierge?.body,currentConcierge?.title,localEdits,save.isPending]);
  useEffect(()=>{
    // Initial autofill is a baseline, not a manual edit. Never replace answers.
    if(!initialized||draftId||validWorkflow||!company||!fill||fill.mode!=="guided"||body!==templateBaseline.body||title!==templateBaseline.title)return;
    const next=autofillTemplate(fill,{company}),rendered=renderTemplateFill(next);
    if(rendered!==body){setFill(next);setBody(rendered);setTemplateBaseline({title,body:rendered});}
  },[company,initialized,draftId,validWorkflow,fill,body,title,templateBaseline]);
  const missingMarkers=remainingTemplateMarkers(body,fill?.templateId);
  const missingCount=new Set([...missingMarkers,...(fill?.mode==="guided"?missingTemplateAnswers(fill).map(q=>q.marker):[])]).size;
  const incomplete=missingCount>0;
  const expandedFill=fill?expandedTemplateFill(fill):null;
  const updateFill=(next:TemplateFill)=>{setFill(next);setBody(renderTemplateFill(next));};
  const chooseJurisdiction=(state?:StateCode)=>{
    setJurisdictionState(state);
    if(fill)setFill({...fill,jurisdictionState:state});
  };
  const applyJurisdictionTerms=(terms:JurisdictionTerms)=>{
    if(fill?.mode==="guided")updateFill({...fill,jurisdictionState:terms.state,jurisdictionTerms:terms});
    else setBody(previous=>addJurisdictionTerms(previous,terms));
  };
  const openManual=()=>{if(fill)setFill({...fill,mode:"manual"});};
  const resumeFill=()=>{if(!fill)return;const next=body===renderTemplateFill(fill)?{...fill,mode:"guided" as const}:createTemplateFill(fill.templateId,body);if(next)updateFill(next);else toast.info("This document has no remaining template placeholders.");};
  const locked=!!draftId&&(detail.isError||detail.data?.hasPdf&&!detail.data.editable);
  const loading=(!!draftId&&detail.isLoading)||(validWorkflow&&kai.isLoading);
  const loadTemplate=(template:StudioTemplate)=>{
    const next=studioTemplateFields(template);
    const form=createTemplateFill(template.id),populated=form?autofillTemplate({...form,jurisdictionState},{company}):null;
    const rendered=populated?renderTemplateFill(populated):next.body;
    setSuggestedSigners(undefined);setFill(populated);setTitle(next.title);setBody(rendered);setTemplateBaseline({title:next.title,body:rendered});enterDetails();
  };
  const applyTemplate=(template:StudioTemplate)=>{
    if(fill?.templateId===template.id&&fill.mode==="guided"){enterDetails();return;}
    const next=studioTemplateFields(template);
    if(templateReplacementNeedsConfirmation({title,body},templateBaseline,next)){
      setPendingTemplate(template);return;
    }
    loadTemplate(template);
  };
  const kaiPlanFields=(plan:KaiStudioTemplate|KaiStudioDocument,notes:string[])=>{
    const nextFill=plan.kind==="template"?{...applyKaiTemplate(plan,company,notes),jurisdictionState}:null;
    return {title:plan.title,body:nextFill?renderTemplateFill(nextFill):plan.kind==="document"?plan.reply:"",fill:nextFill};
  };
  const loadKaiPlan=(plan:KaiStudioTemplate|KaiStudioDocument,notes:string[])=>{
    const next=kaiPlanFields(plan,notes);
    setFill(next.fill);setTitle(next.title);setBody(next.body);setSuggestedSigners(kaiSuggestedRoles(plan));enterDetails();
    toast.success(plan.kind==="template"?"Template populated. Review the details before designing.":"Custom draft loaded. Review all wording before designing.");
  };
  const applyKaiPlan=(plan:KaiStudioTemplate|KaiStudioDocument,notes:string[])=>{
    const next=kaiPlanFields(plan,notes);
    if(templateReplacementNeedsConfirmation({title,body},templateBaseline,next)){setPendingKai({plan,notes});return;}
    loadKaiPlan(plan,notes);
  };
  const insert=(prefix:string)=>{const el=input.current;if(!el)return;const at=el.selectionStart;const start=body.lastIndexOf("\n",at-1)+1;setBody(body.slice(0,start)+prefix+body.slice(start));el.focus()};
  const importFile=async(selectedFile:File)=>{if(body.trim()&&!window.confirm("Replace the current editor text with the imported text?"))return;setImporting(true);try{const text=selectedFile.name.toLowerCase().endsWith(".txt")?(await (selectedFile.size<=240000?selectedFile.text():Promise.reject(new Error("Text file too large.")))):await importWordText(selectedFile);if(typeof text!=="string"||!text.trim()||text.length>60000)throw new Error("Import requires text under 60,000 characters.");setSuggestedSigners(undefined);setFill(null);setBody(text);enterDetails();if(!title)setTitle(selectedFile.name.replace(/\.[^.]+$/,"").slice(0,255));toast.success("Text imported. Review formatting before preparing.")}catch(e){toast.error(e instanceof Error?e.message:"Unable to import file")}finally{setImporting(false);if(file.current)file.current.value=""}};
  const submit=async(prepare:boolean)=>{
    if(!title.trim()||!body.trim())return;
    if(prepare&&incomplete){toast.error("Complete the remaining template information before placing signing fields.");return;}
    const textUnchanged=!!(draftId&&detail.data?.hasPdf&&title.trim()===detail.data.title&&body.trim()===detail.data.body);
    const metadataUnchanged=JSON.stringify(detail.data?.templateFill??null)===JSON.stringify(fill??null);
    if(textUnchanged&&metadataUnchanged){if(prepare)navigate("/studio?draft="+draftId+"&design=1");else toast.success("Draft already saved.");return;}
    if(detail.data?.hasPdf&&!textUnchanged&&!window.confirm("Updating the document regenerates the PDF and clears existing signing fields and custom artwork. Continue?"))return;
    try{const result=await save.mutateAsync({id:draftId,title,body,templateFill:fill,prepare,suggestedSigners:!draftId?suggestedSigners:undefined});if(conciergeLinked)await concierge.save({title,body});void utils.documents.list.invalidate();void utils.documents.detail.invalidate({id:result.id});void utils.studio.detail.invalidate({id:result.id});toast.success("Draft and PDF saved.");navigate(prepare?"/studio?draft="+result.id+"&design=1":"/studio?draft="+result.id)}catch{}
  };
  const busy=save.isPending||importing;
  const canDesign=!!title.trim()&&!!body.trim()&&!incomplete&&!busy;
  const templateOptions=STUDIO_TEMPLATES.filter(t=>t.id!=="blank"&&[t.title,t.category,t.description].join(" ").toLowerCase().includes(templateSearch.toLowerCase().trim()));
  return <div className="fd-studio fd-studio-focused" ref={stageTop}><nav className="wv-tabs" aria-label="Design Studio mode"><button aria-pressed="true">Document mode</button><Link href="/studio?mode=waiver">Waiver mode</Link></nav>
    <StudioHeading title={stage==="create"?"Create a document":"Complete your document"} description={stage==="create"?"Start with Kai, choose a template or write your own.":"Complete the details and review the preview before placing signing fields."} active={stage==="create"?1:2}/>
    <input ref={file} type="file" hidden accept=".docx,.txt" onChange={e=>{const f=e.target.files?.[0];if(f)void importFile(f)}}/>
    {!locked&&!loading&&<StudioStateReview state={jurisdictionState} category={stage==="details"&&fill?categoryForTemplate(fill.templateId):reviewCategory} onState={chooseJurisdiction} onCategory={stage==="details"&&fill?undefined:setReviewCategory} allowTerms={stage==="details"} currentTerms={fill?.mode==="guided"?fill.jurisdictionTerms:readJurisdictionTerms(body)} onApply={applyJurisdictionTerms} disabled={busy}/>}
    {locked?<section className="fd-studio-card"><h2>This draft cannot be edited in Studio</h2><p>Uploaded PDFs remain untouched. Start a new Studio document or prepare the existing PDF.</p><Link href="/studio">New Studio document</Link>{draftId&&<Link href={"/prepare/"+draftId}>Prepare existing PDF</Link>}</section>:loading?<section className="fd-studio-card">Loading document…</section>:<>
      {stage==="create"&&<div className="fd-studio-start-options">
        <div className="fd-studio-source-tabs" role="group" aria-label="Choose how to create your document"><button aria-pressed={startMethod==="kai"} onClick={()=>setStartMethod("kai")}><Sparkles size={18}/><span>Create with Kai<small>Describe what you need</small></span></button><button aria-pressed={startMethod==="templates"} onClick={()=>setStartMethod("templates")}><BookOpen size={18}/><span>Browse templates<small>Choose a starting point</small></span></button><button disabled={busy} onClick={()=>applyTemplate(STUDIO_TEMPLATES[0])}><FilePenLine size={18}/><span>Blank document<small>Write your own</small></span></button><button disabled={busy} onClick={()=>file.current?.click()}><Upload size={18}/><span>Import Word / text<small>{importing?"Importing…":"Use an existing file"}</small></span></button></div>
        {hasEnteredEditor&&<button className="fd-studio-back-details" onClick={enterDetails}><ArrowLeft size={16}/> Back to current document</button>}
      </div>}
      <div className="fd-studio-create-panel" hidden={stage!=="create"||startMethod!=="kai"}><KaiStudioComposer draftId={draftId} disabled={busy} jurisdictionState={jurisdictionState} onApply={applyKaiPlan}/></div>
      {stage==="create"&&startMethod==="templates"&&<section className="fd-studio-card fd-studio-template-picker"><div className="fd-studio-picker-header"><div><h2><BookOpen size={19}/> Choose a template</h2><p>Select a starting point for your agreement.</p></div><label><Search size={16}/><input aria-label="Search starter templates" placeholder="Search templates…" value={templateSearch} onChange={e=>setTemplateSearch(e.target.value)}/></label></div><div className="fd-studio-template-grid">{templateOptions.map(t=><button key={t.id} className={fill?.templateId===t.id?"is-selected":""} disabled={busy} onClick={e=>{templateButton.current=e.currentTarget;applyTemplate(t)}}><span>{t.category}</span><strong>{t.title}</strong><small>{t.description}</small><ArrowRight size={15}/></button>)}</div>{!templateOptions.length&&<p>No templates match your search. Try Create with Kai or start from scratch.</p>}<Link href="/templates" className="fd-studio-saved-templates">My saved templates <ArrowRight size={15}/></Link></section>}
      {stage==="details"&&<>
      {conciergeLinked&&<div className="fd-studio-kai-continuity"><span><Sparkles size={17}/> Kai is working on this same document. Your conversation and credit stay with it.</span><button type="button" onClick={()=>{if(localEdits)void concierge.save({title,body});concierge.open({voice:true});}}>Continue talking to Kai</button>{newerKaiDraft&&localEdits&&<div role="status">Kai saved a newer draft. Your manual edits are still in this editor. <button type="button" onClick={loadConciergeDraft}>Load Kai’s saved version</button></div>}</div>}
      <div className="fd-studio-workbar"><div className="fd-studio-workbar-title"><FileText size={20}/><div><strong>{title||"Untitled document"}</strong><span>{fill?STUDIO_TEMPLATES.find(t=>t.id===fill.templateId)?.title||"Guided template":draftId?"Saved draft":"Custom document"}</span></div></div>
        <div className="fd-studio-workbar-options"><button type="button" disabled={busy} onClick={()=>chooseSource("templates")}><BookOpen size={15}/> Change template</button><button type="button" disabled={busy} onClick={()=>fill?.mode==="guided"&&missingTemplateAnswers(fill).some(q=>q.key!=="billingDisclosure")?setAskKaiSignal(n=>n+1):chooseSource("kai")}><Sparkles size={15}/> Ask Kai</button><button type="button" disabled={busy} onClick={()=>file.current?.click()}><Upload size={15}/> Import</button></div>
        <div className="fd-studio-workbar-actions"><button className="fd-studio-save-secondary" disabled={!title.trim()||body.trim().length<10||waiverDraft.isPending||!company.trim()} title={company.trim()?"Copy document text to a reusable waiver":"Set your organization name in workspace settings first"} onClick={()=>waiverDraft.mutate({title,body,organization:company,validityDays:365,retentionDays:365})}>Use as waiver</button><button className="fd-studio-save-secondary" disabled={!title.trim()||!body.trim()||busy} onClick={()=>void submit(false)}><Save size={16}/> Save draft</button><button className="fd-studio-design-button" disabled={!canDesign} onClick={()=>void submit(true)}>{save.isPending?"Saving…":"Continue to design"}<ArrowRight size={17}/></button></div>
      </div>
      <div className="fd-studio-details-grid">
      <section className="fd-studio-card fd-studio-editor fd-studio-details-editor"><div className="fd-studio-editor-top"><h2>Document details</h2>{incomplete&&<span className="fd-studio-missing-pill">{missingCount} remaining</span>}</div>
      <label>Document title<input value={title} maxLength={255} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Service agreement" disabled={save.isPending}/></label>
      {suggestedSigners&&<div className="fd-studio-signer-summary"><span><Check size={14}/> Kai suggested {suggestedSigners.length} signer{suggestedSigners.length===1?"":"s"}</span><small>{suggestedSigners.map(s=>s.role).join(" · ")}. {draftId?"Existing routing preserved.":"Review in the next step."}</small></div>}
      {expandedFill&&<div className="fd-fill-manual-note"><span>A fuller agreement is available. Keep your existing answers and review the additional terms before designing.</span><button type="button" disabled={busy} onClick={()=>{updateFill(expandedFill);toast.info("Expanded wording loaded. Review all terms and complete any new sections.")}}>Upgrade to full agreement</button></div>}
      {fill?.mode==="guided"?<TemplateFillForm key={fill.templateId+":"+fill.source} form={fill} onChange={updateFill} onManual={openManual} company={company} contacts={contacts.data??[]} recoveredNotes={user?.id&&!fill.kaiNotes?.length?recoverKaiNotes(workspaceDraftScope(user),draftId,title,fill.templateId):[]} askKaiSignal={askKaiSignal} disabled={busy}/>:<>
      {fill&&<div className="fd-fill-manual-note"><span>Manual editing mode. Your existing text is preserved.</span><button type="button" onClick={resumeFill}>Resume guided fill</button></div>}
      <div className="fd-studio-format"><button title="Format line as heading" onClick={()=>insert("## ")}><Heading2 size={18}/> Heading</button><button title="Format line as a bullet" onClick={()=>insert("- ")}><List size={18}/> Bullet</button><button onClick={()=>chooseSource("kai")}><Sparkles size={16}/> Draft with Kai</button></div>
      <label>Document text<textarea ref={input} value={body} maxLength={60000} onChange={e=>setBody(e.target.value)} disabled={save.isPending} placeholder="Enter the agreement text. Start a line with ## for a section heading."/></label>
      {incomplete&&<p className="fd-fill-incomplete">Complete the remaining template information before designing.</p>}<p className="fd-studio-note">{body.length.toLocaleString()} / 60,000 characters</p></>}
      {validWorkflow&&kai.isError&&<p role="alert">Kai draft unavailable. You can paste your text manually.</p>}
      {detail.data?.fieldCount?<p className="fd-studio-note">Changing the document text requires placing signing fields again.</p>:null}
      </section>
      <section className="fd-studio-card fd-studio-preview fd-studio-live-preview"><div className="fd-studio-toolbar"><div><h2><Eye size={19}/> Live preview</h2><p>Updates as you fill in the details.</p></div><button ref={previewButton} disabled={!title.trim()||!body.trim()||previewMutation.isPending} onClick={()=>void openPreview()}>{previewMutation.isPending?"Rendering…":"Preview PDF"}</button></div><div className="fd-studio-paper"><div className="fd-studio-paper-kicker"><span/> DOCUMENT</div><h2>{title||"Your document"}</h2>{body.split("\n").map((line,i)=>/^#{1,3}\s/.test(line)?<h3 key={i}>{line.replace(/^#{1,3}\s+/,"")}</h3>:<p key={i} className={missingMarkers.some(m=>line.includes(m))?"fd-studio-paper-markers":undefined}>{line.replace(/^[-*]\s+/,"• ")||"\u00a0"}</p>)}</div><div className="fd-studio-preview-foot"><span>Text preview · Select Preview PDF for final pagination.</span><Link href="/settings/branding">Manage branding <ArrowRight size={13}/></Link></div></section>
    </div>
    <div className="fd-studio-detail-footer"><span>{incomplete?"Complete the remaining details to continue.":"Ready to review the document and place signing fields."}</span><button className="fd-studio-design-button" disabled={!canDesign} onClick={()=>void submit(true)}>Continue to design <ArrowRight size={17}/></button></div>
    </>}
    </>}
    <Dialog.Root open={!!pendingKai} onOpenChange={open=>{if(!open)setPendingKai(null)}}>
      {pendingKai&&<Dialog.Portal><Dialog.Overlay className="fd-studio-switch-overlay"/><Dialog.Content className="fd-studio-switch-dialog">
        <Dialog.Title>Replace your unsaved changes?</Dialog.Title><Dialog.Description>Loading Kai's suggested document replaces your current unsaved text. Your previously saved documents stay unchanged until you save.</Dialog.Description><div className="fd-studio-switch-actions"><Dialog.Close>Keep editing</Dialog.Close><button className="primary" onClick={()=>{loadKaiPlan(pendingKai.plan,pendingKai.notes);setPendingKai(null)}}>Use Kai's document</button></div>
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
