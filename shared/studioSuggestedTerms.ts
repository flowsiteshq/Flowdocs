// Optional plain-language drafting aids. Never insert these into a contract
// without explicit review. No supplied business facts, dates, amounts, legal
// identities, renewal rules, waivers or choice of law are invented.
export type TemplateChoice={label:string;value:string};
type Suggestion={label:string;text:string};
const suggestions:Record<string,Record<string,Suggestion>>={
 nda:{
  confidential:{label:"Business information and usual exclusions",text:"Confidential information includes nonpublic business, technical, financial, operational and commercial information disclosed for the stated purpose and identified as confidential or reasonably understood to be confidential. It excludes information that is lawfully public without breach, was lawfully known to the recipient before disclosure, is independently developed without use of the confidential information, or is lawfully received from another source without a confidentiality duty."},
  permitted:{label:"Limited use and permitted disclosures",text:"The receiving party may use confidential information only for the stated purpose and disclose it only to persons who need it for that purpose and are subject to appropriate confidentiality obligations. The receiving party will protect the information with reasonable care. Nothing restricts a disclosure required or protected by applicable law, including protected reporting to government agencies or reporting unlawful conduct."},
  return:{label:"Return or secure deletion",text:"Upon a lawful request from the disclosing party or completion of the stated purpose, the receiving party will return or securely delete confidential materials, subject to legal retention obligations and agreed exceptions for routine backups. Any retained confidential material remains subject to the applicable confidentiality obligations."},
  other:{label:"No additional restrictions; preserve protected rights",text:"This agreement grants no license or transfer of ownership and imposes no noncompete, nondisparagement, penalty, arbitration or waiver of protected rights. Nothing limits a lawful report, protected disclosure, cooperation with a government agency, or any other right that cannot lawfully be restricted. Additional terms require express agreement."}
 },
 service:{
  responsibilities:{label:"Balanced cooperation and approval responsibilities",text:"The provider will perform the agreed scope with reasonable care and communicate material delivery issues. The client will provide agreed access, information and approvals needed for the work. Both parties will review deliverables against the agreed scope and promptly identify concerns. Any specific ownership, license, confidentiality or acceptance arrangement must be expressly agreed."},
  termination:{label:"Written changes and mutually agreed termination",text:"Material changes require the parties' agreement before the changed work proceeds. The parties may agree in writing to end the engagement and address outstanding deliverables, agreed fees and materials at that time. Nothing limits either party's remedies or termination rights under applicable law. No additional cancellation fee or notice period is created by this clause."}
 },
 proposal:{
  nextSteps:{label:"Review proposal and confirm the final details",text:"The recipient may ask questions or request changes before accepting. Any revised scope, price or schedule should be confirmed by the parties before work begins. A separate engagement agreement may be prepared if necessary."}
 },
 work:{
  approval:{label:"Scope and deliverable acknowledgment",text:"The parties acknowledge the scope, deliverables, milestones and fees described above, subject to any controlling agreement expressly identified by the parties. Changes require mutual agreement."}
 },
 membership:{
  cancellationProcedure:{label:"Request cancellation through the published contact method",text:"The Member may submit a cancellation request to the Studio using the contact details provided in this agreement or another method required by applicable law. The Studio will confirm receipt, the effective cancellation date and any lawfully due final charges. The agreed notice period is subject to nonwaivable cancellation and refund rights."},
  responsibilities:{label:"Balanced member and studio responsibilities",text:"The Studio will communicate its schedule, applicable facility rules and material changes to services. The Member will follow reasonable disclosed class and safety rules and instructor directions. Both parties will communicate concerns affecting participation or access."},
  safety:{label:"Safety and separate consent safeguards",text:"Participants will follow the Studio's disclosed safety rules and instructor directions. Any required parent or guardian authorization and any separate safety, medical or participation consent must be reviewed before participation. This agreement is not a liability release or authorization for medical treatment."}
 },
 onboarding:{
  acknowledgment:{label:"Acknowledge only completed steps",text:"I acknowledge receipt and review of the completed onboarding steps listed in this document. This acknowledgment does not waive rights or replace any separate agreement or required notice."}
 },
 receipt:{
  acknowledgment:{label:"Acknowledge receipt only",text:"I acknowledge receipt of the item described above, subject to any recorded exceptions. This is not a waiver of rights or an acknowledgment that the item is free from defects."}
 }
};
const choices:Record<string,Record<string,TemplateChoice[]>>={
 nda:{duration:[1,2,3,5].map(n=>({label:n===1?"1 year":n+" years",value:"The confidentiality period is "+n+" year"+(n===1?"":"s")+" from the date of the last signature, subject to rights and obligations under applicable law."}))},
 membership:{term:[{label:"Month-to-month",value:"Membership is month-to-month. Any renewal and recurring-payment authorization must be expressly agreed and disclosed separately."}]},
 receipt:{notes:[{label:"No exceptions to report",value:"No exceptions reported at the time of receipt."}]}
};
export function suggestedTemplateTerm(templateId:string,key:string):Suggestion|undefined{return suggestions[templateId]?.[key]}
export function templateChoices(templateId:string,key:string):TemplateChoice[]{return choices[templateId]?.[key]??[]}
