import {useEffect,useState} from "react";
import {Globe2,BookOpen,ShieldCheck,ChevronDown,Search} from "lucide-react";
import {trpc} from "@/lib/trpc";
import {US_STATES,REVIEW_CATEGORIES,jurisdictionProfile,stateName,reviewCategoryName,jurisdictionTermsSchema,type StateCode,type ReviewCategory,type JurisdictionTerms,type JurisdictionResearchResult} from "../../../shared/jurisdictionReview";
import {toast} from "sonner";
import "./studio-state-review.css";

export default function StudioStateReview({state,category,onState,onCategory,allowTerms,currentTerms,onApply,disabled}:{state?:StateCode;category:ReviewCategory;onState:(state?:StateCode)=>void;onCategory?:(category:ReviewCategory)=>void;allowTerms:boolean;currentTerms?:JurisdictionTerms;onApply:(terms:JurisdictionTerms)=>void;disabled:boolean}){
 const [open,setOpen]=useState(false),[wording,setWording]=useState(""),[research,setResearch]=useState<JurisdictionResearchResult|null>(null),[error,setError]=useState("");
 const chat=trpc.kai.chat.useMutation(),available=trpc.kai.available.useQuery(undefined,{retry:false}),utils=trpc.useUtils();
 const profile=state?jurisdictionProfile(state,category):null;
 const currentResearch=research?.state===state&&research?.category===category?research:null;
 useEffect(()=>{setWording(currentTerms&&currentTerms.state===state?currentTerms.text:"");setError("");},[state,category,currentTerms?.state,currentTerms?.text]);
 async function runResearch(){
  if(!state||chat.isPending)return;
  setError("");setResearch(null);
  try{
   const r=await chat.mutateAsync({mode:"help",action:"discuss",stateResearch:{state,category},messages:[{role:"user",content:"Research the public state-law requirements for this agreement type."}]});
   if(!r.stateReview)throw Error("No official-source research was returned.");
   setResearch(r.stateReview);
  }catch(e){
   setError("Live research was unavailable. Use the official reference links below; no AI document credit was used. Wait 15 seconds before trying again.");
  }finally{void utils.kai.available.invalidate();}
 }
 function apply(){
  if(!state)return;
  const checked=jurisdictionTermsSchema.safeParse({state,text:wording});
  if(!checked.success){toast.error("Enter reviewed wording under 6,000 characters.");return;}
  if(!window.confirm("Include this wording in your draft? Review the complete agreement and any mandatory state-specific notices before sending."))return;
  onApply(checked.data);toast.success("Reviewed state-specific terms added to the draft.");
 }
 return <section className="fd-state-review" aria-label="Agreement jurisdiction">
  <div className="fd-state-review-head"><div className="fd-state-review-name"><Globe2 size={18}/><div><strong>State for legal review</strong><small>Optional · does not select governing law</small></div></div><label className="fd-state-select"><span className="sr-only">U.S. state for legal review</span><select aria-label="U.S. state for legal review" disabled={disabled||chat.isPending} value={state??""} onChange={e=>{onState((e.target.value||undefined) as StateCode|undefined);if(e.target.value)setOpen(true)}}><option value="">Select state</option>{US_STATES.map(([code,name])=><option key={code} value={code}>{name}</option>)}</select></label>{state&&<button type="button" className="fd-state-toggle" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?"Hide review":"State review"}<ChevronDown size={15}/></button>}</div>
  {profile&&open&&<div className="fd-state-review-body"><div className="fd-state-review-heading"><div><h3>{profile.name} · {reviewCategoryName(category)}</h3><p>Drafting aid, not a compliance certification. Another state or local rules may also apply.</p></div>{onCategory&&<select aria-label="Agreement type for state review" disabled={disabled||chat.isPending} value={category} onChange={e=>onCategory(e.target.value as ReviewCategory)}>{REVIEW_CATEGORIES.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>}</div>
   <p className="fd-state-summary">{profile.summary}</p><ul>{profile.questions.map(q=><li key={q}>{q}</li>)}</ul>
   <div className="fd-state-sources"><BookOpen size={16}/><div><strong>Official references</strong>{profile.sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{s.title} ↗</a>)}</div></div>
   <button type="button" className="fd-state-research" disabled={disabled||chat.isPending||!available.data?.configured||!available.data.limit} onClick={()=>void runResearch()}><Search size={16}/>{chat.isPending?"Researching official sources…":"Research current state requirements with Kai"}</button><small className="fd-state-privacy">Search uses only the state and agreement category, not your document or customer information. No document credit is used; fair-use limits apply.</small>
   {error&&<p role="alert" className="fd-state-error">{error}</p>}
   {currentResearch&&<div className="fd-state-research-result"><strong>AI-assisted research · review the underlying sources</strong><p>{currentResearch.summary}</p>{currentResearch.sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{s.title} ↗</a>)}<small>Research time: {new Date(currentResearch.researchedAt).toLocaleDateString()} · Verify current law, applicability and exact mandatory wording.</small></div>}
   {allowTerms&&<div className="fd-state-reviewed-terms"><strong><ShieldCheck size={17}/> Additional reviewed wording</strong><p>Optional: add state-specific wording that you have checked. Research notes do not automatically become contract terms.</p>{currentTerms&&currentTerms.state!==state&&<p className="fd-state-error">Your existing draft includes terms for {stateName(currentTerms.state)}. Changing the selector does not remove those terms.</p>}{currentResearch?.suggestedClause&&<button type="button" disabled={disabled} className="fd-state-research" onClick={()=>setWording(currentResearch.suggestedClause!)}>Review Kai’s suggested wording</button>}{profile.safeguard&&<button type="button" disabled={disabled} className="fd-state-research" onClick={()=>setWording(profile.safeguard)}>Use suggested rights-preserving clause</button>}<label><span>State-specific clause</span><textarea rows={4} maxLength={6000} value={wording} disabled={disabled} onChange={e=>setWording(e.target.value)} placeholder="Paste any reviewed state-required wording or approved additional terms…"/></label><button type="button" disabled={disabled||!wording.trim()} className="fd-state-research" onClick={apply}>{currentTerms?"Apply reviewed wording":"Add reviewed terms to agreement"}</button></div>}
  </div>}
 </section>;
}
