import {z} from "zod";
import {STUDIO_TEMPLATES,LEGACY_STUDIO_TEMPLATES} from "./studioTemplates";
import {suggestedTemplateTerm,templateChoices} from "./studioSuggestedTerms";
import {addJurisdictionTerms,jurisdictionTermsSchema,stateCodeSchema} from "./jurisdictionReview";
type Autofill="company"|"contact"|"contactDetails";
export type TemplateQuestion={key:string;label:string;hint:string;marker:string;multiline:boolean;autofill?:Autofill;aliases?:string[];defaultValue?:string};
type QuestionConfig={key:string;label:string;hint?:string;multiline?:boolean;autofill?:Autofill;aliases?:string[];defaultValue?:string};
const q=(key:string,label:string,hint:string,options:Omit<QuestionConfig,"key"|"label"|"hint">={}):QuestionConfig=>({key,label,hint,...options});
const acceptance="By signing below, the parties acknowledge the terms described in this document.";
const configs:Record<string,QuestionConfig[]>={
 service:[
 q("provider","Service provider","Legal name, address and contact details; add any missing information.",{autofill:"company",multiline:true,aliases:["provider","company","company name","business name"]}),
 q("client","Client","Name, company, email and address as applicable.",{autofill:"contactDetails",multiline:true,aliases:["customer","client name","customer name"]}),
 q("services","Scope of services","What will be provided? Include deliverables.",{multiline:true,aliases:["scope","deliverables","service"]}),
 q("schedule","Schedule","Start date, milestones and completion date.",{multiline:true,aliases:["start date","timeline","dates"]}),
 q("fees","Fees and payment","Amount, payment schedule and expenses.",{multiline:true,aliases:["fee","price","amount","payment terms","service fee"]}),
 q("responsibilities","Responsibilities","Responsibilities, approvals, acceptance criteria, confidentiality and ownership or licenses, if applicable.",{multiline:true}),
 q("termination","Changes and termination","Change approvals, notice, termination, outstanding fees and work.",{multiline:true,aliases:["cancellation","termination"]}),
 q("acceptance","Acceptance","Review or revise the acknowledgment.",{defaultValue:acceptance,multiline:true})],
 proposal:[
 q("client","Client name","Who is the proposal for?",{autofill:"contact",aliases:["client","customer"]}),
 q("objective","Objective","What is the client's goal?",{multiline:true,aliases:["goal","goals"]}),
 q("solution","Proposed solution","Explain the proposed approach and deliverables.",{multiline:true,aliases:["scope","deliverables","solution"]}),
 q("investment","Estimated investment","Itemize fees, taxes and costs.",{multiline:true,aliases:["price","fee","fees","amount","budget"]}),
 q("timeline","Timeline","Describe the proposed schedule.",{multiline:true,aliases:["schedule","start date"]}),
 q("nextSteps","Next steps","How can the client accept or ask questions?",{multiline:true,aliases:["acceptance"]})],
 nda:[
 q("parties","Parties and purpose","Who are the legal parties, who is sharing information (one or both), and why?",{multiline:true,aliases:["parties","purpose"]}),
 q("confidential","Confidential information","Identify the information covered and exclusions.",{multiline:true,aliases:["confidentiality"]}),
 q("permitted","Permitted use and disclosure","Describe permitted use and disclosure.",{multiline:true,aliases:["use","disclosure"]}),
 q("duration","Duration","Choose a confidentiality period from the last signature, or enter your own term and start date.",{aliases:["term","period"]}),
 q("return","Return or deletion","Describe the agreed handling of materials.",{multiline:true,aliases:["return","deletion"]}),
 q("other","Other terms","Enter reviewed terms or explicitly state not applicable.",{multiline:true})],
 work:[
 q("overview","Project overview","Enter the project name and purpose.",{multiline:true,aliases:["project","project name","purpose"]}),
 q("scope","Scope","In-scope and out-of-scope work.",{multiline:true}),
 q("deliverables","Deliverables and milestones","List deliverables, dates and acceptance criteria.",{multiline:true,aliases:["deliverables","milestones","timeline"]}),
 q("contacts","Project contacts","Identify responsible parties.",{multiline:true,autofill:"contactDetails",aliases:["contact","client","customer"]}),
 q("fees","Fees and assumptions","Enter fees and key assumptions.",{multiline:true,aliases:["fees","price","amount"]}),
 q("approval","Approval","Review or revise the acknowledgment.",{multiline:true,defaultValue:acceptance})],
 quote:[
 q("customer","Customer","Enter the person or business receiving the quote.",{autofill:"contactDetails",multiline:true,aliases:["client","client name","customer name"]}),
 q("items","Items","One item per line: item, quantity, unit price and total.",{multiline:true,aliases:["line items","products","services"]}),
 q("totals","Totals","Enter subtotal, tax, discount, and total.",{multiline:true,aliases:["total","amount","price"]}),
 q("validity","Validity and payment terms","Expiration date and payment arrangements.",{multiline:true,aliases:["expiration","due date","payment terms"]}),
 q("acceptance","Acceptance","Review or revise the acknowledgment.",{multiline:true,defaultValue:"By signing below, the recipient acknowledges the offer described in this quote."})],
 membership:[
 q("business","Business / studio","Legal business name, location, address and contact details.",{autofill:"company",multiline:true,aliases:["company","studio","business name"]}),
 q("member","Member / client","Member name and contact details; identify the guardian if applicable.",{autofill:"contactDetails",multiline:true,aliases:["client","member name","customer","client name"]}),
 q("service","Membership or training service","Membership level, class frequency, location, included services and any exclusions.",{multiline:true,aliases:["membership","subscription","training","package"]}),
 q("access","Start date and access","Effective date, access locations, timetable, booking and attendance policy.",{multiline:true,aliases:["start date","schedule"]}),
 q("billing","Fees and billing terms","Enrollment fee, dues, billing frequency, first due date and any disclosed additional charges.",{multiline:true,aliases:["fee","fees","price","billing","payment terms","monthly fee"]}),
 q("billingDisclosure","Recurring payment disclosure","Review this statement; separate payment authorization is required.",{multiline:true,defaultValue:"This agreement does not itself authorize or create automatic charges. Any recurring payment requires separate payment authorization, with the amount, interval, renewal terms and cancellation instructions disclosed."}),
 q("term","Membership term and renewal","Initial term or month-to-month; expiration or expressly agreed renewal. Do not assume renewal.",{multiline:true,aliases:["term","duration","membership term","renewal term"]}),
 q("renewal","Changes, renewal and cancellation","Exact cancellation notice, membership changes and freeze options; review against the term above.",{multiline:true,aliases:["cancellation","renewal","termination"]}),
 q("cancellationProcedure","Cancellation method and notices","Where and how should a member cancel? Explain the effective date and final charges, subject to applicable rights.",{multiline:true,aliases:["cancellation method","notice","cancellation contact","cancellation procedure"]}),
 q("refunds","Refunds, pauses and interruptions","Refund terms, missed classes, pauses and closures; make inapplicable items explicit.",{multiline:true,aliases:["refund","refund policy","pauses","interruptions"]}),
 q("responsibilities","Client and studio responsibilities","Describe attendance, facility rules and applicable policies.",{multiline:true,aliases:["responsibilities","rules"]}),
 q("safety","Participation safety and consent","Applicable participation rules, age restrictions, guardian consent and any separate safety or consent form. Enter not applicable where appropriate.",{multiline:true,aliases:["safety","guardian","minor","consent"]}),
 q("acceptance","Review and acceptance","Review or revise the acknowledgment.",{multiline:true,defaultValue:acceptance+" Any payment authorization must be processed separately."})],
 onboarding:[
 q("member","Team member","Name, role and start date.",{autofill:"contact",multiline:true,aliases:["employee","employee name","team member name","name"]}),
 q("activities","First-day activities","List activities and responsible contacts.",{multiline:true,aliases:["activities"]}),
 q("equipment","Equipment and access","List equipment, systems and training.",{multiline:true,aliases:["equipment","access"]}),
 q("policies","Policies to review","List the applicable policies.",{multiline:true,aliases:["policies"]}),
 q("acknowledgment","Acknowledgment","Review or revise the acknowledgment.",{multiline:true,defaultValue:"I acknowledge the completed onboarding steps listed in this document."})],
 receipt:[
 q("recipient","Received by","Enter recipient name.",{autofill:"contact",aliases:["recipient","recipient name","client","customer"]}),
 q("item","Item or document","Description and date received.",{multiline:true,aliases:["item","document","description"]}),
 q("notes","Notes","Relevant details or exceptions. Enter None if none apply.",{multiline:true}),
 q("acknowledgment","Acknowledgment","Review or revise the acknowledgment.",{multiline:true,defaultValue:"I acknowledge receipt of the item described above."})],
};
export const guidedTemplateIds=Object.keys(configs);
export const kaiNotesSchema=z.array(z.string().trim().min(1).max(12000)).max(4);
export const partialAnswerSchema=z.object({text:z.string().trim().min(1).max(6000),question:z.string().trim().min(1).max(400)});
export type PartialAnswer=z.infer<typeof partialAnswerSchema>;
export const partialAnswersSchema=z.record(z.string(),partialAnswerSchema).refine(v=>Object.keys(v).length<=40);
export const templateFillSchema=z.object({
 templateId:z.string().refine(id=>guidedTemplateIds.includes(id),"Unknown starter template"),
 source:z.string().max(60000),
 values:z.record(z.string(),z.string().max(6000)).superRefine((v,ctx)=>{if(Object.keys(v).length>40)ctx.addIssue({code:"custom",message:"Too many template answers"});}),
 mode:z.enum(["guided","manual"]),
 jurisdictionState:stateCodeSchema.optional(),
 jurisdictionTerms:jurisdictionTermsSchema.optional(),
 kaiNotes:kaiNotesSchema.optional(),
 pendingDetails:z.record(z.string(),z.string().trim().min(1).max(400)).refine(v=>Object.keys(v).length<=40).optional()
});
export type TemplateFill=z.infer<typeof templateFillSchema>;
export function templateQuestions(templateId:string):TemplateQuestion[]{
 const template=STUDIO_TEMPLATES.find(t=>t.id===templateId);
 const markers=Array.from((template?.body??"").matchAll(/\[[^\]\n]+\]/g),m=>m[0]);
 const rows=configs[templateId]??[];
 return markers.flatMap((marker,i)=>{const row=rows[i];return row?[{...row,marker,hint:row.hint??marker.slice(1,-1),multiline:!!row.multiline}]:[]});
}
export function fillQuestions(form:TemplateFill){return templateQuestions(form.templateId).filter(q=>form.source.includes(q.marker))}
export function createTemplateFill(templateId:string,source?:string):TemplateFill|null{
 const template=STUDIO_TEMPLATES.find(t=>t.id===templateId);
 if(!template||!guidedTemplateIds.includes(templateId))return null;
 const base=source??template.body;
 const form:TemplateFill={templateId,source:base,values:{},mode:"guided"};
 for(const q of fillQuestions(form))if(q.defaultValue)form.values[q.key]=q.defaultValue;
 return fillQuestions(form).length?form:null;
}
export function expandedTemplateFill(form:TemplateFill):TemplateFill|null{
 if(form.mode!=="guided")return null;
 const old=LEGACY_STUDIO_TEMPLATES.find(t=>t.id===form.templateId);
 const current=STUDIO_TEMPLATES.find(t=>t.id===form.templateId);
 if(!old||!current||form.source!==old.body||old.body===current.body)return null;
 const expanded=createTemplateFill(form.templateId);
 if(!expanded)return null;
 return {...expanded,values:{...expanded.values,...form.values},jurisdictionState:form.jurisdictionState,jurisdictionTerms:form.jurisdictionTerms,kaiNotes:form.kaiNotes,pendingDetails:form.pendingDetails};
}
export function renderTemplateFill(form:TemplateFill){
 const questions=fillQuestions(form);const byMarker=new Map(questions.map(q=>[q.marker,q]));
 // Single pass: answers are literal and cannot accidentally replace another marker.
 const body=form.source.replace(/\[[^\]\n]+\]/g,m=>{const q=byMarker.get(m);return q&&form.values[q.key]?.trim()?form.values[q.key].trim()+(form.pendingDetails?.[q.key]?"\n"+m:""):m});
 return form.jurisdictionTerms?addJurisdictionTerms(body,form.jurisdictionTerms):body;
}
// An extraction note is not an agreed fact. Do not mark an ambiguous party
// relationship or purpose as complete, even for previously saved guided drafts.
export function isUncertainKaiAnswer(text:string){
 return /\b(?:not specified|not provided|not confirmed|to be determined|to be confirmed|unknown|unclear|unspecified|needs clarification)\b/i.test(text)||/^\s*(?:TBD|TBC)\s*$/i.test(text);
}
export function answerComplete(form:TemplateFill,key:string){
 const value=form.values[key]?.trim();
 return !!value&&!form.pendingDetails?.[key]&&!(key==="parties"&&isUncertainKaiAnswer(value));
}
export function missingTemplateAnswers(form:TemplateFill){return fillQuestions(form).filter(q=>!answerComplete(form,q.key))}
export function missingSuggestedTerms(form:TemplateFill){
 return missingTemplateAnswers(form).flatMap(q=>{const suggestion=suggestedTemplateTerm(form.templateId,q.key);return suggestion&&!form.values[q.key]?.trim()?[{key:q.key,question:q.label,...suggestion}]:[]});
}
export function applySuggestedTerms(form:TemplateFill,keys:string[]){
 const values={...form.values};
 for(const s of missingSuggestedTerms(form))if(keys.includes(s.key))values[s.key]=s.text;
 return {...form,values};
}
export function choicesForQuestion(form:TemplateFill,key:string){return templateChoices(form.templateId,key);}
export function appendKaiNotes(existing:string[]|undefined,incoming:string[]){
 // Preserve the original description, then the most recent user clarifications.
 const unique=Array.from(new Set([...(existing??[]),...incoming].map(x=>x.trim().slice(0,12000)).filter(Boolean)));
 return unique.length<=4?unique:[unique[0],...unique.slice(-3)];
}
export function confirmTemplateAnswer(form:TemplateFill,key:string,value?:string){
 const answer=(value??form.values[key]??"").trim();
 if(!answer||isUncertainKaiAnswer(answer)||!fillQuestions(form).some(q=>q.key===key))return form;
 const pendingDetails={...form.pendingDetails}; delete pendingDetails[key];
 return {...form,values:{...form.values,[key]:answer},pendingDetails};
}
export function mergeKaiFill(form:TemplateFill,answers:Record<string,string>,replaceExisting=false,partials:Record<string,PartialAnswer>={}){
 const values={...form.values},pendingDetails={...form.pendingDetails};let filled=0,partialCount=0;
 for(const q of fillQuestions(form)){
  const answer=answers[q.key]?.trim();
  if(q.key==="billingDisclosure"||answerComplete(form,q.key)&&!replaceExisting)continue;
  if(answer&&answer.length<=6000&&!isUncertainKaiAnswer(answer)){
   if(values[q.key]!==answer||pendingDetails[q.key])filled++;
   values[q.key]=answer;delete pendingDetails[q.key];continue;
  }
  const partial=partials[q.key];
  if(partial&&partial.text.trim()&&!isUncertainKaiAnswer(partial.text)&&partial.text.length<=6000&&partial.question.trim()&&partial.question.length<=400){
   // Don't replace an existing user-entered partial fact with a possibly less complete model answer.
   if(!values[q.key]?.trim()||isUncertainKaiAnswer(values[q.key]))values[q.key]=partial.text.trim();
   pendingDetails[q.key]=partial.question;partialCount++;
  }
 }
 return {form:{...form,values,pendingDetails},filled,partialCount};
}
export function remainingTemplateMarkers(body:string,templateId?:string){
 const questions=templateId?templateQuestions(templateId):guidedTemplateIds.flatMap(templateQuestions);
 return Array.from(new Set(questions.map(q=>q.marker).filter(marker=>body.includes(marker))));
}
export function inferTemplateFill(title:string,body:string){
 const candidates=STUDIO_TEMPLATES.filter(t=>t.id!=="blank"&&t.title.toLowerCase()===title.trim().toLowerCase());
 const selected=candidates.find(t=>remainingTemplateMarkers(body,t.id).length);
 return selected?createTemplateFill(selected.id,body):null;
}
export function autofillTemplate(form:TemplateFill,details:{company?:string;contact?:{name:string;email?:string;company?:string|null}}){
 const values={...form.values};
 for(const q of fillQuestions(form)){
  if(values[q.key]?.trim())continue;
  if(q.autofill==="company"&&details.company?.trim())values[q.key]=details.company.trim();
  if(q.autofill==="contact"&&details.contact)values[q.key]=details.contact.name;
  if(q.autofill==="contactDetails"&&details.contact)values[q.key]=[details.contact.name,details.contact.company,details.contact.email].filter(Boolean).join("\n");
 }
 return {...form,values};
}
const normalize=(key:string)=>key.toLowerCase().replace(/[^a-z0-9]/g,"");
export function quickFillTemplate(form:TemplateFill,text:string,replaceExisting=false){
 const questions=fillQuestions(form),lookup=new Map<string,TemplateQuestion>();
 for(const q of questions)for(const name of [q.key,q.label,...(q.aliases??[])])lookup.set(normalize(name),q);
 const values={...form.values},pendingDetails={...form.pendingDetails};const filled=new Set<string>();let unrecognized=0,skipped=0;let current:TemplateQuestion|undefined;
 for(const line of text.split(/\r?\n/)){
  const match=line.match(/^\s*([^:：]{1,80})\s*[:：]\s*(.*)$/);
  if(match){current=lookup.get(normalize(match[1]));if(!current){unrecognized++;continue;}const value=match[2].trim();if(!value){current=undefined;continue;}if(answerComplete(form,current.key)&&!replaceExisting&&!filled.has(current.key)){skipped++;current=undefined;continue;}values[current.key]=value.slice(0,6000);delete pendingDetails[current.key];filled.add(current.key);}
  else if(line.trim()&&current&&filled.has(current.key)){values[current.key]=(values[current.key]+"\n"+line.trim()).slice(0,6000);}
  else if(line.trim())unrecognized++;
 }
 return {form:{...form,values,pendingDetails},filled:filled.size,unrecognized,skipped};
}
