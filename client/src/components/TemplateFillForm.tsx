import {useState} from "react";
import {Building2,CheckCircle2,ClipboardPaste,FilePenLine,UserRound,ChevronDown,Sparkles} from "lucide-react";
import {autofillTemplate,fillQuestions,missingTemplateAnswers,quickFillTemplate,type TemplateFill,type TemplateQuestion} from "../../../shared/studioTemplateFill";
import {toast} from "sonner";
import "./template-fill.css";
type Contact={id:number;name:string;email:string;company?:string|null};
export default function TemplateFillForm({form,onChange,onManual,company,contacts,disabled}:{form:TemplateFill;onChange:(next:TemplateFill)=>void;onManual:()=>void;company:string;contacts:Contact[];disabled:boolean}){
 const questions=fillQuestions(form),missing=missingTemplateAnswers(form),filled=questions.length-missing.length;
 const [folded,setFolded]=useState<string[]>(()=>questions.filter(q=>form.values[q.key]?.trim()).map(q=>q.key));
 const [showCompleted,setShowCompleted]=useState(false);
 const foldedQuestions=questions.filter(q=>folded.includes(q.key)&&Boolean(form.values[q.key]?.trim()));
 const activeQuestions=showCompleted?questions:questions.filter(q=>!foldedQuestions.includes(q));
 const collapseCompleted=(next:TemplateFill)=>{setFolded(fillQuestions(next).filter(q=>next.values[q.key]?.trim()).map(q=>q.key));setShowCompleted(false);};
 const [quick,setQuick]=useState(false),[notes,setNotes]=useState(""),[replace,setReplace]=useState(false);
 const applyContact=(id:string)=>{const contact=contacts.find(c=>c.id===Number(id));if(!contact)return;const next=autofillTemplate(form,{contact});onChange(next);collapseCompleted(next);if(JSON.stringify(next.values)===JSON.stringify(form.values))toast.info("Contact fields are already filled. Clear a field to use a different contact.");else toast.success("Contact details filled. Add any missing details.");};
 const applyNotes=()=>{const result=quickFillTemplate(form,notes,replace);onChange(result.form);collapseCompleted(result.form);setQuick(false);toast.message(`${result.filled} field${result.filled===1?"":"s"} filled · ${result.skipped} existing field${result.skipped===1?"":"s"} kept${result.unrecognized?` · ${result.unrecognized} unmatched line(s)`:""}`);};
 return <div className="fd-template-fill">
  <div className="fd-fill-head"><div><h2>Complete the sections</h2><p>Fill missing details, then review the full agreement wording and any applicable local requirements.</p></div><span className="fd-fill-progress-label">{filled}/{questions.length} complete</span></div>
  <div className="fd-fill-progress" aria-label={`${filled} of ${questions.length} sections complete`}><span style={{width:`${questions.length?filled/questions.length*100:100}%`}}/></div>
  <div className="fd-fill-fast fd-fill-fast-compact"><strong><Sparkles size={15}/> Quick fill</strong>
  <div className="fd-fill-shortcuts">
  {company&&questions.some(q=>q.autofill==="company")&&<button type="button" disabled={disabled} onClick={()=>{const next=autofillTemplate(form,{company});onChange(next);collapseCompleted(next);toast.success("Saved company name applied to empty fields.")}}><Building2 size={16}/> Use company</button>}
  {contacts.length>0&&questions.some(q=>q.autofill==="contact"||q.autofill==="contactDetails")&&<label className="fd-fill-contact"><UserRound size={16}/><select aria-label="Autofill from saved contact" disabled={disabled||!contacts.length} value="" onChange={e=>applyContact(e.target.value)}><option value="">{contacts.length?"Choose saved contact":"No saved contacts"}</option>{contacts.map(c=><option key={c.id} value={c.id}>{c.name}{c.company?" · "+c.company:""}</option>)}</select></label>}
  <button type="button" aria-expanded={quick} disabled={disabled} onClick={()=>setQuick(v=>!v)}><ClipboardPaste size={16}/> Paste details <ChevronDown size={14}/></button>
  </div>
  {quick&&<div className="fd-fill-paste"><label>Paste labeled details<textarea value={notes} maxLength={30000} onChange={e=>setNotes(e.target.value)} placeholder={questions.slice(0,4).map(q=>q.label+": …").join("\n")} rows={5}/></label><p>Use one “Label: value” per line. Unmatched lines stay out of the document.</p><label className="fd-fill-replace"><input type="checkbox" checked={replace} onChange={e=>setReplace(e.target.checked)}/> Replace existing answers</label><button type="button" className="fd-fill-apply" disabled={disabled||!notes.trim()} onClick={applyNotes}>Apply quick fill</button></div>}
  </div>
  <div className="fd-fill-section-heading"><strong>{showCompleted?"All sections":"Details to review"}</strong>{filled>0&&<button type="button" onClick={()=>{if(showCompleted){collapseCompleted(form);}else setShowCompleted(true);}}>{showCompleted?"Collapse completed":`Review all ${questions.length} sections`}</button>}</div>
  <div className="fd-fill-questions">{activeQuestions.map(q=>{const i=questions.indexOf(q);const answer=form.values[q.key]??"";return <label key={q.key} className="fd-fill-question"><span><span className="fd-fill-num">{i+1}</span>{q.label}{answer.trim()&&<CheckCircle2 size={15} className="fd-fill-check"/>}</span><small>{q.hint}</small>{q.multiline?<textarea aria-label={q.label} rows={q.defaultValue?2:3} value={answer} maxLength={6000} disabled={disabled} onChange={e=>onChange({...form,values:{...form.values,[q.key]:e.target.value}})}/>:<input aria-label={q.label} value={answer} maxLength={1000} disabled={disabled} onChange={e=>onChange({...form,values:{...form.values,[q.key]:e.target.value}})}/>}</label>})}</div>
  {!showCompleted&&foldedQuestions.length>0&&<div className="fd-folded-answers"><button aria-expanded={false} type="button" onClick={()=>setShowCompleted(true)}><CheckCircle2 size={17}/><span><strong>{foldedQuestions.length} completed section{foldedQuestions.length===1?"":"s"}</strong><small>{foldedQuestions.map(q=>q.label).join(" · ")}</small></span><ChevronDown size={16}/></button></div>}
  {missing.length?<p className="fd-fill-incomplete" role="status">{missing.length} section{missing.length!==1?"s":""} still need details. Complete them to continue. You can save a draft at any time.</p>:<p className="fd-fill-complete"><CheckCircle2 size={16}/> All template sections completed. Review the wording and PDF before designing.</p>}
  <button type="button" className="fd-fill-manual" onClick={onManual} disabled={disabled}><FilePenLine size={16}/> Edit document text manually</button>
 </div>;
}
