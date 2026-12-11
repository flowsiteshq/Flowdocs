export const LEGACY_STUDIO_TEMPLATES = [
  {id:"blank",category:"General",title:"Blank document",description:"Start with your own content.",body:""},
  {id:"service",category:"Business",title:"Service agreement",description:"Define services, fees, timing and responsibilities.",body:"## Parties\n[Provider name and address]\n[Client name and address]\n\n## Services\n[Describe the scope of services and deliverables.]\n\n## Schedule\n[Start date, milestones and completion date.]\n\n## Fees and payment\n[Amount, payment schedule and any agreed expenses.]\n\n## Responsibilities\n[Describe each party's responsibilities.]\n\n## Changes and termination\n[Agree on change requests and termination conditions.]\n\n## Acceptance\n[Review all terms before signing.]"},
  {id:"proposal",category:"Sales",title:"Business proposal",description:"Present an offer, project scope and estimated costs.",body:"## Prepared for\n[Client name]\n\n## Objective\n[Describe the client's goals.]\n\n## Proposed solution\n[Describe the approach and deliverables.]\n\n## Estimated investment\n[Itemize fees, taxes and other costs.]\n\n## Timeline\n[Describe the proposed schedule.]\n\n## Next steps\n[Describe how the client can accept or ask questions.]"},
  {id:"nda",category:"Business",title:"Confidentiality agreement outline",description:"A starting outline for a reviewed confidentiality agreement.",body:"## Parties and purpose\n[Identify the parties and reason for disclosure.]\n\n## Confidential information\n[Define information covered and exclusions.]\n\n## Permitted use and disclosure\n[Specify how information may be used and shared.]\n\n## Duration\n[Agree on the period of confidentiality.]\n\n## Return or deletion\n[Agree on procedures for handling materials.]\n\n## Other terms\n[Obtain appropriate legal review before signing.]"},
  {id:"work",category:"Operations",title:"Statement of work",description:"Outline deliverables, milestones and acceptance criteria.",body:"## Project overview\n[Project name and purpose.]\n\n## Scope\n[In-scope and out-of-scope work.]\n\n## Deliverables and milestones\n[List deliverables, dates, and acceptance criteria.]\n\n## Project contacts\n[Identify responsible parties.]\n\n## Fees and assumptions\n[Agree on fees and key assumptions.]\n\n## Approval\n[Review and confirm the statement of work.]"},
  {id:"quote",category:"Sales",title:"Quote",description:"Itemize an offer for products or services.",body:"## Prepared for\n[Customer]\n\n## Items\n[Item / quantity / unit price / total]\n\n## Totals\n[Subtotal, tax, discount, total]\n\n## Validity and payment terms\n[Expiration date and payment terms.]\n\n## Acceptance\n[Review the offer before signing.]"},
  {id:"membership",category:"Fitness & wellness",title:"Membership enrollment agreement",description:"Prepare a client membership or personal training agreement with editable service, renewal and cancellation terms. No automatic charges are created.",body:"## Studio and member\n[Business name and contact details]\n[Member name and contact details]\n\n## Membership or training service\n[Selected membership, classes or training package; services included and any limitations.]\n\n## Start date and access\n[Start date, schedule, booking and attendance policies.]\n\n## Fees and billing terms\n[Enrollment fee, membership fee, billing frequency, first due date, taxes and other applicable charges.]\n[If recurring payment is offered separately, disclose the exact amount, interval, renewal terms and how to cancel. This agreement does not itself authorize or create automatic charges.]\n\n## Changes, renewal and cancellation\n[Describe the approved term, renewal, freeze and cancellation policy, including effective dates.]\n\n## Client and studio responsibilities\n[Review attendance, facility rules, communication and any applicable policies. Use separately approved safety or consent forms if appropriate.]\n\n## Review and acceptance\n[Review all fields and applicable terms before signing. Process any payment authorization separately through an approved payment provider.]"}, 
  {id:"onboarding",category:"HR",title:"Onboarding checklist",description:"Set expectations for a new team member.",body:"## Team member\n[Name, role, start date]\n\n## First-day activities\n[List required activities and contacts.]\n\n## Equipment and access\n[List equipment, systems and training.]\n\n## Policies to review\n[List applicable policies.]\n\n## Acknowledgment\n[Confirm the completed onboarding steps.]"},
  {id:"receipt",category:"Operations",title:"Acknowledgment of receipt",description:"Record receipt of a document, item or information.",body:"## Received by\n[Recipient name]\n\n## Item or document\n[Description and date received.]\n\n## Notes\n[Relevant details or exceptions.]\n\n## Acknowledgment\n[I acknowledge receipt of the item described above.]"},
] as const;

// The guided form captures commercial facts once. These editable draft clauses
// give those facts contractual context without inventing additional business
// terms. Old drafts retain their exact stored source unless explicitly upgraded.
const expandedBodies:Record<string,string>={
 service:`## 1. Parties to the agreement
The following service provider and client (together, the parties) enter into this agreement for the services identified below.
Service provider: [Provider name and address]
Client: [Client name and address]

## 2. Scope and deliverables
The provider will perform the agreed services and deliver the work described below. The client will review the deliverables against the requirements identified in this agreement. Work outside the stated scope is not included unless the parties separately agree to it.
[Describe the scope of services and deliverables.]

## 3. Schedule and milestones
The parties will coordinate the agreed commencement date, milestones and completion schedule. Each party will communicate promptly if a dependency or other issue affects delivery. Any revised schedule is subject to mutual agreement.
[Start date, milestones and completion date.]

## 4. Fees, expenses and payment
The client will pay the agreed charges according to the schedule below. Any additional work, reimbursable expenses, taxes or other charges must be disclosed and handled in accordance with the agreed terms and applicable law.
[Amount, payment schedule and any agreed expenses.]
This agreement does not itself authorize an automatic payment or a new charge.

## 5. Cooperation, responsibilities and deliverable review
The parties will cooperate reasonably to carry out their responsibilities. The agreed allocation of access, materials, approvals, acceptance criteria, confidentiality, ownership and licenses (if applicable) is as follows:
[Describe each party's responsibilities.]
No intellectual property transfer or additional confidentiality commitment is implied merely by the inclusion of a deliverable; any specific arrangement should be expressly agreed.

## 6. Changes and termination
A proposed change to scope, price, schedule or other material terms should be recorded and agreed before the changed work proceeds. On termination, the parties will address outstanding work, delivery, fees and other obligations in accordance with the terms below and any applicable rights.
[Agree on change requests and termination conditions.]

## 7. Communications and applicable rights
The parties should use their agreed contact details to communicate questions, concerns and proposed changes. Nothing in this document limits a right or remedy that cannot lawfully be limited. Any additional dispute resolution, governing law, liability or warranty provision must be expressly agreed and reviewed for the relevant jurisdiction.

## 8. Acceptance
The parties intend the written terms above, together with any attachments expressly incorporated by them, to reflect their agreed scope and obligations. Each party should receive a copy of the completed agreement.
[Review all terms before signing.]

Provider signature / date

Client signature / date
`,
 proposal:`## 1. Prepared for
This proposal presents an offer for the consideration of the following prospective client:
[Client name]

## 2. Objective
The proposal is designed to address the client's stated goals, establish the intended outcome and provide a common basis for evaluating the proposed work.
[Describe the client's goals.]

## 3. Proposed solution and deliverables
The proposed approach, expected deliverables and scope are described below. The parties should confirm dependencies, exclusions and acceptance criteria before committing to a final scope.
[Describe the approach and deliverables.]

## 4. Estimated investment
The estimate below identifies the proposed fees, applicable costs and any stated assumptions. Additional services or changes can be priced separately for the client's review; no additional charges are authorized by this proposal alone.
[Itemize fees, taxes and other costs.]

## 5. Timeline and implementation
The proposed schedule is based on the stated milestones and dependencies. Both parties should confirm availability, required materials and approvals before work begins.
[Describe the proposed schedule.]

## 6. Next steps
The following describes the process for questions, approval or acceptance. The parties should confirm whether a separate service agreement is required and review all agreed terms before work commences.
[Describe how the client can accept or ask questions.]
`,
 nda:`## 1. Parties and authorized purpose
The parties identified below anticipate exchanging information for the specified purpose. This agreement describes the conditions under which the information may be received, used and disclosed.
[Identify the parties and reason for disclosure.]

## 2. Confidential information and exclusions
The protected information and any agreed exclusions are identified below. Information that falls outside the agreed definition or is expressly excluded is not subject to the confidentiality obligations in this agreement.
[Define information covered and exclusions.]

## 3. Permitted use, disclosure and safeguards
The receiving party will limit use of protected information to the authorized purpose, treat it with reasonable care and disclose it only as permitted by the agreed terms. The following identifies authorized recipients, permitted uses, and any agreed disclosure procedures:
[Specify how information may be used and shared.]
If disclosure is required by applicable law or lawful process, nothing in this agreement requires a party to violate that requirement. Where legally permitted, the parties may coordinate appropriate notice and protection of the information.

## 4. Duration
The confidentiality obligations apply for the period specified below. The parties should confirm the treatment of disclosures made before the agreement and obligations that continue after its end.
[Agree on the period of confidentiality.]

## 5. Return, deletion and retention
The receiving party will handle the return, deletion or retention of covered materials as stated below, subject to applicable legal retention duties and agreed exceptions.
[Agree on procedures for handling materials.]

## 6. Other agreed terms
Any obligations concerning intellectual property, remedies, permitted retention, applicable law, or additional restrictions should be expressly stated and reviewed before signing.
[Obtain appropriate legal review before signing.]

## 7. Acknowledgment and signatures
The parties acknowledge the confidentiality conditions set out in this document. The disclosure of information does not by itself transfer ownership or grant permission to use it beyond the agreed purpose.

Authorized party signature / date

Authorized party signature / date
`,
 work:`## 1. Project overview
This statement of work describes the project, intended outcomes and agreed responsibilities.
[Project name and purpose.]

## 2. Scope of work
The work included and excluded from this engagement is specified below. Any material change to the scope, fees or schedule must be agreed by the parties before the changed work proceeds.
[In-scope and out-of-scope work.]

## 3. Deliverables, milestones and acceptance
The parties will use the agreed deliverables, milestone dates and acceptance criteria to evaluate completion. Review and approval responsibilities should be clear before work commences.
[List deliverables, dates, and acceptance criteria.]

## 4. Project contacts and coordination
The following identifies the persons responsible for coordination, decisions, required access and approvals. The parties will communicate material issues that may affect delivery.
[Identify responsible parties.]

## 5. Fees, assumptions and dependencies
The pricing and assumptions below form the basis of the agreed work. If any assumption changes, the parties should review its effect on the scope, timing or costs and record the agreed resolution.
[Agree on fees and key assumptions.]

## 6. Approval
The parties acknowledge this statement of work and any expressly incorporated attachments. If the work is governed by a separate agreement, the parties should review this statement together with that agreement and resolve any conflicting provisions before approval.
[Review and confirm the statement of work.]

Project authorization / date

Client authorization / date
`,
 quote:`## 1. Prepared for
This quote sets out the described goods or services and proposed prices for:
[Customer]

## 2. Quoted items
The quoted items, quantities and pricing are identified below. Any changes to quantities, specifications or the scope may require a revised quote for the customer's approval.
[Item / quantity / unit price / total]

## 3. Price summary
The price summary below should identify any applicable taxes, discounts, delivery costs and total amount due. Review the itemized charges and totals together before accepting.
[Subtotal, tax, discount, total]

## 4. Validity and payment terms
The offer remains subject to the specified validity period, availability and payment arrangements. Any additional material conditions should be agreed before the transaction. This quote alone does not authorize an automatic payment.
[Expiration date and payment terms.]

## 5. Acceptance
[Review the offer before signing.]
`,
 membership:`## 1. Parties and purpose
This membership agreement records the terms on which the business identified below will provide the agreed membership or training services to the member. The business and member are referred to in this agreement as the Studio and Member respectively.
Studio: [Business name and contact details]
Member: [Member name and contact details]

## 2. Membership package and included services
The Studio agrees to make the membership services described below available to the Member in accordance with the agreed package, location, schedule and limitations. The Member agrees to use the services in accordance with the disclosed membership terms. Additional classes, equipment, testing, private instruction or other services are included only if stated in the agreed package.
[Selected membership, classes or training package; services included and any limitations.]

## 3. Effective date, access and attendance
The membership commences on the agreed start date. Access to classes or facilities is subject to the stated timetable, reservation requirements and attendance arrangements. The Studio will communicate material changes affecting availability and address them in accordance with the agreed terms and applicable rights.
[Start date, schedule, booking and attendance policies.]

## 4. Enrollment charges, dues and payment
The Member agrees to pay the fees expressly stated below in accordance with the agreed payment schedule. One-time enrollment charges and periodic dues are separate obligations as specified below. Additional fees or changes in price must be disclosed and agreed in accordance with applicable law.
[Enrollment fee, membership fee, billing frequency, first due date, taxes and other applicable charges.]

## 5. Recurring payments and separate authorization
[If recurring payment is offered separately, disclose the exact amount, interval, renewal terms and how to cancel. This agreement does not itself authorize or create automatic charges.]
The Studio will provide the relevant payment terms before obtaining separate authorization. The Member's signature on this agreement is not permission to debit a card or bank account.

## 6. Membership duration, renewal and changes
The duration, any fixed commitment, renewal arrangements, freeze options and agreed cancellation notice period are described below. No automatic renewal applies unless the parties expressly agree to it and the renewal terms are disclosed. Any changes to material membership terms must be handled consistently with the agreed arrangements and applicable law.
Initial term and renewal: [Specify initial membership term and renewal or expiration; distinguish month-to-month from fixed-term commitments.]
Changes, freezes and cancellation notice: [Describe the approved term, renewal, freeze and cancellation policy, including effective dates.]

## 7. Cancellation procedure and notices
The Studio will make the agreed cancellation procedure and contact method available to the Member. Cancellation requests will be handled in accordance with the agreed notice period and applicable rights, including any statutory cancellation rights that override the contractual terms.
[Provide the cancellation contact or method, notice requirements and how the effective cancellation date and final charges are determined.]

## 8. Refunds, interruptions and membership pauses
The following terms describe agreed refunds, pauses, credits and the handling of service interruptions, closures or circumstances that prevent access. No undisclosed penalty or nonrefundable charge is added by this agreement.
[Specify refund and pause arrangements, missed sessions and service interruptions; state any inapplicable items explicitly.]

## 9. Member and Studio responsibilities
The Studio will explain the applicable rules, provide the services in accordance with the agreed package, and communicate material changes. The Member agrees to follow the disclosed facility and class rules, respect instructors and other participants, and inform the Studio of issues affecting participation. The agreed responsibilities are:
[Review attendance, facility rules, communication and any applicable policies. Use separately approved safety or consent forms if appropriate.]

## 10. Participation safety and consent
Physical activity may involve risks. The parties should review the safety requirements, suitability of the activities and any required participant or parent/guardian consent before participation. If a separate waiver, medical consent, media release or guardian authorization is required, it should be provided and reviewed separately. This membership agreement does not itself release liability, authorize medical treatment, or waive a participant's rights.
[Identify applicable safety rules, age restrictions, minor/guardian consent arrangements and separate forms if needed; state what does not apply.]

## 11. Questions, disputes and applicable rights
The parties should raise membership or billing concerns using the agreed contact details and seek a fair resolution. This agreement is subject to applicable law, including consumer protections and any rights that cannot lawfully be waived. This agreement does not require arbitration, specify an exclusive court, or waive otherwise available remedies. Any additional terms or disclosures required by applicable law shall be provided and reviewed before the Member commits to the membership.

## 12. Review and acceptance
The parties acknowledge that the membership services, fees, duration, renewal and cancellation arrangements above are the terms they have reviewed and agreed. Each party should receive a copy of the completed agreement. If the Member is a minor, the appropriate parent or legal guardian should review and sign any required consent.
[Review all fields and applicable terms before signing. Process any payment authorization separately through an approved payment provider.]

Member or authorized guardian signature / date


Studio representative signature / date
`,
 onboarding:`## 1. Team member
This checklist records the assigned onboarding activities and information for the following team member:
[Name, role, start date]

## 2. First-day activities and orientation
The team member and responsible contacts should review the onboarding schedule together and identify any items that remain outstanding.
[List required activities and contacts.]

## 3. Equipment, access and training
Record the equipment, accounts, training or access provided, along with any outstanding steps. Access should be granted only for the role's authorized duties.
[List equipment, systems and training.]

## 4. Policies to review
The listed policies should be provided for review. Completion of this checklist does not replace any separate employment agreement, required policy disclosure or consent.
[List applicable policies.]

## 5. Acknowledgment
[Confirm the completed onboarding steps.]
`,
 receipt:`## 1. Recipient
This acknowledgment records receipt by the following person or organization:
[Recipient name]

## 2. Item or document received
The item, document or information and the date of receipt are described below.
[Description and date received.]

## 3. Notes and exceptions
The recipient may record relevant conditions, missing items or discrepancies. This acknowledgment records receipt only; it does not establish acceptance of unrelated terms, a waiver of rights, or agreement that the item is free from defects.
[Relevant details or exceptions.]

## 4. Acknowledgment
[I acknowledge receipt of the item described above.]
`,
};
export const STUDIO_TEMPLATES=LEGACY_STUDIO_TEMPLATES.map(t=>({...t,body:expandedBodies[t.id]??t.body}));
