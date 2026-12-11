import {useState} from "react";
import {Building2,CheckCircle2,ClipboardPaste,FilePenLine,UserRound,ChevronDown,Sparkles} from "lucide-react";
import {autofillTemplate,fillQuestions,missingTemplateAnswers,quickFillTemplate,type TemplateFill} from "../../../shared/studioTemplateFill";
import {toast} from "sonner";
import "./template-fill.css";
type Contact={id:number;name:string;email:string;company?:string|null};
export default function TemplateFillForm({form,onChange,onManual,company,contacts,disabled}:{form:TemplateFill;onChange:(next:TemplateFill)=>void;onManual:()=>void;company:string;contacts:Contact[];disabled:boolean}){
 const questions=fillQuestions(form),missing=missingTemplateAnswers(form),filled=questions.length-missing.length;
 const [quick,setQuick]=useState(false),[notes,setNotes]=useState(""),[replace,setReplace]=useState(false);
 const applyContact=(id:string)=>{const contact=contacts.find(c=>c.id===Number(id));if(!contact)return;const next=autofillTemplate(form,{contact});onChange(next);if(JSON.stringify(next.values)===JSON.stringify(form.values))toast.info("Contact fields are already filled. Clear a field to use a different contact.");else toast.success("Contact details filled. Add any missing details.");};
 const applyNotes=()=>{const result=quickFillTemplate(form,notes,replace);onChange(result.form);toast.message(`${result.filled} field${result.filled===1?"":"s"} filled · ${result.skipped} existing field${result.skipped===1?"":"s"} kept${result.unrecognized?` · ${result.unrecognized} unmatched line(s)`:""}`);};
 return <div className="fd-template-fill">
  <div className="fd-fill-head"><div><span className="fd-studio-step">STEP 1 · FILL IN DETAILS</span><h2><Sparkles size={18}/> Customize this template</h2><p>Enter your information once. The document preview updates automatically.</p></div><span className="fd-fill-progress-label">{filled}/{questions.length} complete</span></div>
  <div className="fd-fill-progress" aria-label={`${filled} of ${questions.length} sections complete`}><span style={{width:`${questions.length?filled/questions.length*100:100}%`}}/></div>
  <div className="fd-fill-fast"><strong><Sparkles size={15}/> Quick fill</strong><p>Use saved details or paste labeled information to fill multiple sections at once. Review any missing addresses, dates or terms.</p>
  <div className="fd-fill-shortcuts">
  {questions.some(q=>q.autofill==="company")&&<button type="button" disabled={disabled||!company} onClick={()=>{onChange(autofillTemplate(form,{company}));toast.success("Saved company name applied to empty fields.")}}><Building2 size={16}/>{company?"Use saved company":"No saved company name"}</button>}
  {questions.some(q=>q.autofill==="contact"||q.autofill==="contactDetails")&&<label className="fd-fill-contact"><UserRound size={16}/><select aria-label="Autofill from saved contact" disabled={disabled||!contacts.length} value="" onChange={e=>applyContact(e.target.value)}><option value="">{contacts.length?"Choose saved contact":"No saved contacts"}</option>{contacts.map(c=><option key={c.id} value={c.id}>{c.name}{c.company?" · "+c.company:""}</option>)}</select></label>}
  <button type="button" aria-expanded={quick} disabled={disabled} onClick={()=>setQuick(v=>!v)}><ClipboardPaste size={16}/> Paste details <ChevronDown size={14}/></button>
  </div>
  {quick&&<div className="fd-fill-paste"><label>Paste labeled details<textarea value={notes} maxLength={30000} onChange={e=>setNotes(e.target.value)} placeholder={questions.slice(0,4).map(q=>q.label+": …").join("\n")} rows={5}/></label><p>Use one “Label: value” per line. Unmatched lines stay out of the document.</p><label className="fd-fill-replace"><input type="checkbox" checked={replace} onChange={e=>setReplace(e.target.checked)}/> Replace existing answers</label><button type="button" className="fd-fill-apply" disabled={disabled||!notes.trim()} onClick={applyNotes}>Apply quick fill</button></div>}
  </div>
  <div className="fd-fill-questions">{questions.map((q,i)=>{const answer=form.values[q.key]??"";return <label key={q.key} className="fd-fill-question"><span><span className="fd-fill-num">{i+1}</span>{q.label}{answer.trim()&&<CheckCircle2 size={15} className="fd-fill-check"/>}</span><small>{q.hint}</small>{q.multiline?<textarea aria-label={q.label} rows={q.defaultValue?2:3} value={answer} maxLength={6000} disabled={disabled} onChange={e=>onChange({...form,values:{...form.values,[q.key]:e.target.value}})}/>:<input aria-label={q.label} value={answer} maxLength={1000} disabled={disabled} onChange={e=>onChange({...form,values:{...form.values,[q.key]:e.target.value}})}/>}</label>})}</div>
  {missing.length?<p className="fd-fill-incomplete" role="status">{missing.length} section{missing.length!==1?"s":""} still need details. Fill them in before placing signing fields; you can save an incomplete draft.</p>:<p className="fd-fill-complete"><CheckCircle2 size={16}/> All template sections completed. Review the wording and PDF before designing.</p>}
  <button type="button" className="fd-fill-manual" onClick={onManual} disabled={disabled}><FilePenLine size={16}/> Edit document text manually</button>
 </div>;
}
