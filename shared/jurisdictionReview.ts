import {z} from "zod";
import {AGREEMENT_PROFILES,selectAgreementProfiles} from "./kaiAgreementKnowledge";

export const US_STATES=[
 ["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],["CA","California"],
 ["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["DC","District of Columbia"],
 ["FL","Florida"],["GA","Georgia"],["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],
 ["IN","Indiana"],["IA","Iowa"],["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],
 ["ME","Maine"],["MD","Maryland"],["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],
 ["MS","Mississippi"],["MO","Missouri"],["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],
 ["NH","New Hampshire"],["NJ","New Jersey"],["NM","New Mexico"],["NY","New York"],
 ["NC","North Carolina"],["ND","North Dakota"],["OH","Ohio"],["OK","Oklahoma"],["OR","Oregon"],
 ["PA","Pennsylvania"],["RI","Rhode Island"],["SC","South Carolina"],["SD","South Dakota"],
 ["TN","Tennessee"],["TX","Texas"],["UT","Utah"],["VT","Vermont"],["VA","Virginia"],
 ["WA","Washington"],["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"]
] as const;
export type StateCode=typeof US_STATES[number][0];
const names=new Map<string,string>(US_STATES);
export const stateCodeSchema=z.custom<StateCode>(v=>typeof v==="string"&&names.has(v),"Select a U.S. state or district");
export function stateName(state:StateCode){return names.get(state)!;}
export const REVIEW_CATEGORIES=[
 ["general","General business agreement"],["service","Service / independent contractor"],["proposal","Business proposal"],["nda","Confidentiality / NDA"],["work","Statement of work"],["quote","Quote / sale"],["membership","Membership / fitness / training"],["onboarding","Employment / onboarding"],["receipt","Acknowledgment of receipt"],["lease","Real estate / lease"],["purchase","Purchase / sale agreement"],["release","Waiver / release"],["partnership","Partnership / operating agreement"],["other","Other agreement"]
] as const;
export type ReviewCategory=typeof REVIEW_CATEGORIES[number][0];
const categories=new Map<string,string>(REVIEW_CATEGORIES);
export const reviewCategorySchema=z.custom<ReviewCategory>(v=>typeof v==="string"&&categories.has(v),"Select an agreement type");
export const agreementProfileIdSchema=z.string().refine(id=>AGREEMENT_PROFILES.some(p=>p.id===id),"Select a known agreement profile");
export const jurisdictionResearchSchema=z.object({state:stateCodeSchema,category:reviewCategorySchema,agreementProfileId:agreementProfileIdSchema.optional()});
export type JurisdictionResearchRequest=z.infer<typeof jurisdictionResearchSchema>;
export type ResearchSource={title:string;url:string};
export type JurisdictionResearchResult={state:StateCode;category:ReviewCategory;agreementProfileId?:string;summary:string;sources:ResearchSource[];researchedAt:string;suggestedClause?:string};
export const jurisdictionTermsSchema=z.object({state:stateCodeSchema,text:z.string().trim().min(1).max(6000)});
export type JurisdictionTerms=z.infer<typeof jurisdictionTermsSchema>;
export function reviewCategoryName(category:ReviewCategory){return categories.get(category)!;}
export function agreementResearchName(input:JurisdictionResearchRequest){
 return AGREEMENT_PROFILES.find(p=>p.id===input.agreementProfileId)?.title??reviewCategoryName(input.category);
}
export function agreementResearchRequest(state:StateCode,texts:string[]):JurisdictionResearchRequest{
 const profile=selectAgreementProfiles(texts,1)[0];
 if(!profile)return {state,category:"other"};
 const template=profile.templateId;
 const category:ReviewCategory=template?categoryForTemplate(template):profile.category==="Real estate"?(profile.id==="realpurchase"?"purchase":"lease"):profile.category==="Employment"?"onboarding":profile.category==="Fitness & recreation"?(profile.id==="waiver"?"release":"membership"):profile.category==="Sales"?"purchase":profile.category==="Technology & IP"?"service":profile.id==="partnership"||["jointventure","operating","shareholder"].includes(profile.id)?"partnership":profile.id==="settlement"||profile.id==="consent"||profile.id==="release"?"release":"other";
 return {state,category,agreementProfileId:profile.id};
}
// Detect only explicitly stated review locations, not addresses, account locale,
// citizenship, party names, or a two-letter word in ordinary conversation.
export function explicitReviewStates(text:string,allowStandalone=false):StateCode[]{
 const clean=text.trim().replace(/[.!?]+$/,"");
 const found=new Set<StateCode>();
 for(const [code,name] of US_STATES){
  if((allowStandalone&&(clean.toLowerCase()===name.toLowerCase()||clean===code))||new RegExp("\\b(?:in|based in|located in|operates in|state of|laws? of|governed by|for the state of|review for)\\s+"+name+"\\b","i").test(clean)||new RegExp("\\b"+name+"\\s+(?:state law|law|laws|jurisdiction)\\b","i").test(clean))found.add(code);
 }
 // Washington DC is distinct from Washington state.
 if(/\bWashington[, ]+D\.?C\.?\b/i.test(clean)){found.delete("WA");found.add("DC")}
 return Array.from(found);
}
export function skipJurisdictionAnswer(text:string){return /^(?:not sure|i don'?t know|unknown|skip(?: state(?: review)?)?|general draft|no state yet|outside (?:the )?us)[.!?]*$/i.test(text.trim())}

export function categoryForTemplate(id?:string):ReviewCategory{return reviewCategorySchema.safeParse(id).success&&id!=="other"?id as ReviewCategory:"general";}
export const GOVERNMENT_SOURCES:ResearchSource[]=[
 {title:"USAGov — State governments and agencies",url:"https://www.usa.gov/state-governments"},
 {title:"Law Library of Congress — Guide to Law Online",url:"https://www.loc.gov/research-centers/law-library-of-congress/researcher-resources/guide-to-law-online/"},
];
const federalNda:ResearchSource={title:"U.S. Code — Speak Out Act, 42 U.S.C. § 19403",url:"https://www.govinfo.gov/content/pkg/USCODE-2024-title42/html/USCODE-2024-title42-chap164-sec19403.htm"};
const federalRecurring:ResearchSource={title:"FTC — negative option subscriptions and cancellation",url:"https://consumer.ftc.gov/articles/getting-and-out-free-trials-auto-renewals-and-negative-option-subscriptions"};
type RulePack={summary:string;questions:string[];source:ResearchSource;safeguard:string};
// These are review aids from the linked public authority, not a comprehensive statutory
// checklist. Never infer that a law applies to a specific business just from its category.
const membershipPacks:Partial<Record<StateCode,RulePack>>={
 TX:{summary:"Texas Occupations Code Chapter 702 contains specialized health-spa contract requirements. Confirm whether this business and arrangement are covered, including any exemptions.",questions:["If Chapter 702 applies, confirm registration or applicable exemption, required contract disclosures and notice format.","Check statutory cancellation, refund and closure/relocation protections against the proposed notice and fee policies."],source:{title:"Texas Legislature — Occupations Code, Chapter 702, Subchapter G",url:"https://tcss.legis.texas.gov/resources/OC/htm/OC.702.htm"},safeguard:"If this membership is subject to Texas Occupations Code Chapter 702, the Member retains all applicable statutory cancellation, refund and other protections. No contractual notice period or fee overrides a mandatory right. The Studio will provide any required registration information and notices in the required form."},
 MD:{summary:"Maryland's consumer protection agency specifically identifies health clubs, weight loss centers and self-defense schools as subject to registration and consumer protection requirements. Check whether the agreement is covered.",questions:["Confirm the facility's registration and any required financial security or contract notices.","Check the statutory three-day cancellation right and permitted notice method; confirm all other applicable refund and contract provisions."],source:{title:"Maryland Attorney General — Health clubs, weight loss centers and self-defense schools",url:"https://oag.maryland.gov/i-need-to/Pages/health-clubs-weight-loss-centers-and-self-defense-schools-information-for-consumers.aspx"},safeguard:"To the extent Maryland's health club or self-defense school protections apply, the Member retains the applicable statutory cancellation and refund rights, including the right to cancel within the statutory initial cancellation period. Any contractual notice period is subject to these rights. The Studio will furnish required registration and cancellation disclosures."},
 NY:{summary:"New York's Attorney General describes mandatory health club contract protections concerning duration, price, cancellation and refunds.",questions:["Check Health Club Services Act coverage, permissible term and price, and the initial cancellation right.","Confirm legally required cancellation grounds, methods, renewal cancellation windows and refund deadlines; use the required notices."],source:{title:"New York Attorney General — Health clubs and gyms",url:"https://ag.ny.gov/resources/individuals/consumer-issues/health-clubs-gyms"},safeguard:"If the New York Health Club Services Act applies, the Member keeps every applicable statutory cancellation and refund right, including rights relating to renewal, changes to offered services and other qualifying circumstances. The Studio will make legally required cancellation methods available. No inconsistent contractual term limits those rights."},
 CA:{summary:"California has specialized requirements for health studio service contracts. Check the currently applicable Civil Code and agency guidance, rather than relying on a generic notice period.",questions:["Confirm health-studio coverage and mandatory contract disclosures and initial cancellation windows.","Review cancellation for disability, relocation and other qualifying events, fees, refunds and renewal protections."],source:{title:"California Department of Consumer Affairs — Health Studio Services Contract Law guide",url:"https://www.dca.ca.gov/publications/legal_guides/w_10.pdf"},safeguard:"If California's health studio services contract provisions apply, the Member retains any legally required cancellation and refund rights. The Studio will provide the required notices and cancellation methods. The membership terms do not limit mandatory consumer protections."},
 FL:{summary:"Florida regulates certain health studio contracts, including cancellation and refund protections in long-term memberships.",questions:["Determine whether the studio and membership fall within the health studio law and required registration or exemption.","Check required initial cancellation, closure or relocation, death or incapacity, and refund provisions."],source:{title:"Florida Department of Agriculture and Consumer Services — Health studios",url:"https://www.fdacs.gov/Consumer-Resources/Consumer-Rights-and-Responsibilities/Health-Studios"},safeguard:"If Florida's health studio requirements apply, the Member retains applicable statutory cancellation and refund rights, including rights arising when services are unavailable or in other legally specified circumstances. The Studio will provide any mandatory notices and refund qualifying amounts as required by law."}
};
const ndaPacks:Partial<Record<StateCode,RulePack>>={
 CA:{summary:"California limits certain confidentiality and non-disparagement provisions in employment, separation and settlement agreements. Ordinary business trade-secret protection is distinct.",questions:["Is this a commercial NDA, employment NDA, separation or dispute settlement?","If employment or settlement is involved, check California Government Code § 12964.5 and Code of Civil Procedure §§ 1001 and 1002.5, including any required notice language."],source:{title:"California Civil Rights Department — Confidentiality and non-disparagement guidance",url:"https://calcivilrights.ca.gov/wp-content/uploads/sites/32/2022/11/Employment-Separation-and-Settlement-Agreements-Limitations-FAQ_ENG.pdf"},safeguard:"Nothing in this agreement prevents a person from discussing or reporting unlawful workplace conduct, cooperating with a government agency, making a protected disclosure, or exercising rights protected by applicable California or federal law. Confidentiality obligations apply only to information that may lawfully be protected."},
 WA:{summary:"Washington RCW 49.44.211 restricts certain nondisclosure and nondisparagement terms between employers and employees concerning unlawful conduct, including some contractor agreements.",questions:["Determine whether this is an employment-related agreement covered by RCW 49.44.211.","Review protected disclosures and any proposed restrictions; distinguish genuine trade secrets from reports of unlawful conduct."],source:{title:"Washington Legislature — RCW 49.44.211",url:"https://apps.leg.wa.gov/RCW/default.aspx?cite=49.44.211"},safeguard:"Nothing in this agreement restricts disclosures protected by Washington RCW 49.44.211 or other applicable law, including protected discussions or reports of unlawful workplace conduct. No party will be penalized for exercising a protected right. Lawful trade-secret protection remains subject to those rights."},
 NY:{summary:"New York General Obligations Law § 5-336 regulates certain nondisclosure provisions concerning discrimination, harassment or retaliation claims.",questions:["Distinguish ordinary commercial confidentiality from workplace agreements and resolution of discrimination, harassment or retaliation claims.","If § 5-336 applies, verify consent, plain-language, consideration, revocation and agency-disclosure requirements with counsel."],source:{title:"New York Senate — General Obligations Law § 5-336",url:"https://www.nysenate.gov/legislation/laws/GOB/5-336"},safeguard:"This agreement does not restrict any disclosure, complaint, participation in an investigation, or communication with a government agency protected by New York General Obligations Law § 5-336 or other applicable law. Confidentiality provisions are subject to the mandatory rights of the person making the disclosure."}
};
const issues:Record<ReviewCategory,string[]>={
 general:["Confirm the applicable jurisdiction, type of transaction, parties' capacity, and any mandatory notices.","Review restrictions on liability, remedies, dispute resolution, and electronic execution."],
 service:["Check applicable licensing, consumer notices and service-specific cancellation rules.","Review independent-contractor classification where relevant; confirm IP, liability and payment terms."],
 proposal:["Confirm whether the offer is binding, applicable price disclosures, sales taxes and service-specific notices.","Check any applicable consumer cancellation requirements before acceptance."],
 nda:["Distinguish commercial confidentiality, worker agreements and settlement-related NDA terms.","Review protected regulatory reporting, trade-secret scope, confidentiality duration and state limits on restrictive clauses."],
 work:["Check any industry-specific licensing, contractor status and mandatory notices.","Confirm scope, acceptance, changes, payment and termination terms against the controlling contract."],
 quote:["Check required consumer price and tax disclosures, product-specific terms and cancellation or return rights.","Confirm validity, acceptance and any required licensing information."],
 membership:["Check health club, fitness studio, martial arts or consumer-service law coverage and registration or exemption.","Check statutory notice, cancellation, renewal, refund and closure protections; review separate recurring-payment consent.","Confirm guardian consent and any separately reviewed safety documents."],
 onboarding:["Check applicable wage, worker classification, protected disclosures, accommodation and required employment notices.","Keep onboarding acknowledgment separate from employment terms, waivers and statutory notices."],
 receipt:["Confirm whether a statutory delivery, receipt or disclosure format applies.","Avoid turning an acknowledgment of receipt into an unintended waiver or acceptance."],
 lease:["Check local and state landlord-tenant requirements, disclosures, deposits, notices and prohibited terms.","Confirm property type and location; use any mandated forms and obtain local review."],
 purchase:["Confirm asset type, title transfer, taxes, disclosures, delivery, warranty and cancellation or return rules.","Review consumer or industry-specific requirements if applicable."],
 release:["Identify what is being released, whether a minor is involved, and enforceability limitations.","Check mandatory notices and nonwaivable rights; never assume a general release is legally effective."],
 partnership:["Check business entity type, formation jurisdiction, fiduciary duties, ownership, governance and withdrawal rules.","Confirm statutory requirements and separate tax/legal advice."],
 other:["Identify the transaction type and regulated industry, parties, location and applicable statutory notices.","Review any nonwaivable rights, required wording and limitations with local counsel."]
};
export function jurisdictionProfile(state:StateCode,category:ReviewCategory){
 const pack=category==="membership"?membershipPacks[state]:["nda","onboarding"].includes(category)?ndaPacks[state]:undefined;
 const sources=[...(pack?[pack.source]:[]),...(category==="membership"?[federalRecurring]:["nda","onboarding"].includes(category)?[federalNda]:[]),...GOVERNMENT_SOURCES];
 return {state,name:stateName(state),category,summary:pack?.summary??"A general agreement foundation is available. State-specific rules for this agreement type have not yet been mapped in the built-in reference library; research the applicable requirements before use.",questions:[...(pack?.questions??[]),...issues[category]],sources,hasStateReference:!!pack,safeguard:pack?.safeguard??""};
}
export function jurisdictionDraftContext(state:StateCode){
 // Do not give the model authority to decide choice of law. Curated, conditional
 // profiles are provided for routing questions, not automatic statutory claims.
 const profiles=REVIEW_CATEGORIES.flatMap(([category])=>{const p=jurisdictionProfile(state,category);return p.hasStateReference?[{category,summary:p.summary,questions:p.questions,sources:p.sources.slice(0,1)}]:[]});
 return "The user selected "+stateName(state)+" as a jurisdiction for REVIEW, not an agreed choice of law. Ask whether the state actually applies and about any other relevant locations or mandatory notices. Do not claim state-law compliance or invent statutes, notices, deadlines, legal conclusions, or governing-law clauses. Preserve business terms while flagging conflicts or unknowns for review. For templates, prompt the user to review state-specific requirements when applicable. For custom drafts, ask for any required reviewed wording or use neutral language preserving nonwaivable rights; never pretend that generic savings language satisfies a statutory notice. Built-in official-source review aids (conditional; not exhaustive): "+JSON.stringify(profiles)+". Other agreement types need current official-source research via the Studio jurisdiction panel.";
}
export function readJurisdictionTerms(body:string):JurisdictionTerms|undefined {
 const match=/^## Additional state-specific terms \(([^)]+)\)\r?\n([\s\S]*?)(?=^##\s|$(?![\s\S]))/m.exec(body);
 const code=match&&US_STATES.find(([,name])=>name===match[1])?.[0];
 if(!match||!code||!match[2].trim())return undefined;
 return {state:code,text:match[2].trim()};
}
export function addJurisdictionTerms(body:string,terms:JurisdictionTerms){
 const section="## Additional state-specific terms ("+stateName(terms.state)+")\n"+terms.text.trim()+"\n\n";
 // Replace the editor-managed section only when a user explicitly reapplies reviewed wording.
 const existing=/^## Additional state-specific terms \(([^)]+)\)\r?\n[\s\S]*?(?=^##\s|$(?![\s\S]))/m.exec(body);
 if(existing&&US_STATES.some(([,name])=>name===existing[1]))return body.slice(0,existing.index)+section+body.slice(existing.index+existing[0].length).trimStart();
 const heading=/^##\s+(?:\d+\.\s*)?(?:Review and acceptance|Acceptance|Approval|Acknowledgment(?: and signatures)?|Next steps)\s*$/m;
 const match=heading.exec(body);
 return match&&typeof match.index==="number"?body.slice(0,match.index)+section+body.slice(match.index):body.trimEnd()+"\n\n"+section.trimEnd();
}
