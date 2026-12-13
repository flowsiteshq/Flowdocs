import { z } from "zod";

export const EXPRESS_CATEGORY_IDS = ["agreement", "letter", "proposal", "invoice", "policy", "minutes", "procedure", "consent", "custom"] as const;
export type ExpressCategory = typeof EXPRESS_CATEGORY_IDS[number];
export const EXPRESS_CATEGORIES: { id: ExpressCategory; label: string; description: string; example: string }[] = [
  { id: "agreement", label: "Agreement", description: "Services, memberships, NDAs and other agreements", example: "Create a service agreement between Acme Design and Jordan Lee for a $500 logo project, delivered January 15. Payment is due on delivery." },
  { id: "letter", label: "Letter", description: "Professional letters, notices and correspondence", example: "Write a warm welcome letter to new members of our organization. Explain that orientation is Monday at 10 AM." },
  { id: "proposal", label: "Proposal", description: "Project plans, scopes of work and estimates", example: "Create a proposal for a four-page website for a local bakery. Include design, mobile layout and contact form for $1,200." },
  { id: "invoice", label: "Invoice", description: "An editable invoice with your supplied line items", example: "Create an invoice from Acme Design to Jordan Lee for logo design, $500 USD. Invoice INV-104, issued January 2, 2027, due January 15, 2027. No tax applies." },
  { id: "policy", label: "Policy", description: "Workplace, operations and customer policies", example: "Write an internal remote-work policy. Employees may work remotely Tuesday and Thursday, and must be available from 10 AM to 3 PM." },
  { id: "minutes", label: "Meeting minutes", description: "Decisions and action items from your notes", example: "Turn these notes into meeting minutes: Operations meeting, January 4, 2027. Alex and Jordan attended. Approved the new schedule. Alex will send it to the team by Friday." },
  { id: "procedure", label: "Procedure", description: "Checklists, instructions and operating procedures", example: "Write an opening checklist for a small martial arts studio: unlock, inspect the mats, check the first-aid kit, turn on lights and open check-in." },
  { id: "consent", label: "Consent or waiver", description: "Participant and guardian forms for review", example: "Create a parent permission form for a children's field trip to the science museum on January 15, 2027. Include emergency contact and parent signature fields." },
  { id: "custom", label: "Something else", description: "Reports, plans and any other editable document", example: "Create a one-page project brief with objectives, audience, deliverables, timeline and success measures." },
];

export const expressInputSchema = z.object({
  prompt: z.string().trim().min(3, "Describe the document you want to create.").max(12000),
  category: z.enum(["auto", ...EXPRESS_CATEGORY_IDS]).default("auto"),
  workflowId: z.string().uuid(),
  mode: z.enum(["ai", "starter"]).default("ai"),
});
export type ExpressInput = z.infer<typeof expressInputSchema>;

export const expressDraftSchema = z.object({
  title: z.string().trim().min(1).max(255),
  body: z.string().trim().min(40).max(12000),
  category: z.enum(EXPRESS_CATEGORY_IDS),
  missingDetails: z.array(z.string().trim().min(1).max(240)).max(20),
  signerRoles: z.array(z.string().trim().min(1).max(60)).max(10),
}).strict();
export type ExpressDraft = z.infer<typeof expressDraftSchema> & { source: "ai" | "starter" };
export type ExpressResult = ExpressDraft & {
  elapsedMs: number;
  charged: boolean;
  workflowId: string;
  notice: string | null;
  reused: boolean;
};

/** Literal tokens, so the review form can replace them without interpreting code. */
export function findExpressPlaceholders(body: string): string[] {
  return Array.from(new Set(Array.from(body.matchAll(/\[[^\]\n]{1,240}\]/g))
    .filter(match => !/^\d+(?:[\s,–-]+\d+)*$/.test(match[0].slice(1,-1)))
    .filter(match => !/^\((?:https?:\/\/|mailto:|#)[^\s)]*\)/i.test(body.slice((match.index ?? 0) + match[0].length)))
    .map(match => match[0])));
}

export function inferExpressCategory(prompt: string): ExpressCategory {
  if (/\b(waiver|consent|permission|guardian)\b/i.test(prompt)) return "consent";
  if (/\b(invoice|receipt|bill for)\b/i.test(prompt)) return "invoice";
  if (/\b(meeting minutes|minutes of|meeting notes)\b/i.test(prompt)) return "minutes";
  if (/\b(procedure|checklist|SOP|instructions)\b/i.test(prompt)) return "procedure";
  if (/\b(proposal|scope of work|estimate|quote)\b/i.test(prompt)) return "proposal";
  if (/\b(policy|policies|handbook)\b/i.test(prompt)) return "policy";
  if (/\b(letter|notice|correspondence|memo)\b/i.test(prompt)) return "letter";
  if (/\b(agreement|contract|NDA|lease|membership)\b/i.test(prompt)) return "agreement";
  return "custom";
}

/** Instant, explicitly incomplete starters. No invented commercial terms or legal policies. */
export function createExpressStarter(category: ExpressCategory | "auto", prompt = "", organizationName = ""): ExpressDraft {
  const kind = category === "auto" ? inferExpressCategory(prompt) : category;
  const organization = organizationName.trim().slice(0,120) || "[Organization name]";
  const guardian = /\b(child|children|kid|kids|minor|parent|guardian|youth)\b/i.test(prompt);
  const templates: Record<ExpressCategory, { title: string; body: string; signerRoles: string[] }> = {
    agreement: {
      title: "Agreement",
      body: `## 1. Parties and purpose\nThis draft records the proposed arrangement between ${organization} and [Other party name] concerning [Purpose of agreement].\n\n## 2. Scope\n[Describe the services, deliverables or activity and each party's responsibilities].\n\n## 3. Dates and payment\n[State the agreed dates, duration, amounts and payment arrangements, or confirm that no payment applies].\n\n## 4. Changes and ending the arrangement\n[State the agreed process for changes, cancellation, notices and any refunds].\n\n## 5. Additional confirmed terms\n[Add any other agreed terms, or enter None].\n\n## 6. Review and acceptance\nThe parties should review the completed terms before accepting this agreement.\n\n${organization}\nName: ____________________\nSignature: ____________________  Date: ____________________\n\n[Other party name]\nSignature: ____________________  Date: ____________________`,
      signerRoles: ["Organization representative", "Other party"],
    },
    letter: {
      title: "Professional Letter",
      body: `${organization}\n[Date]\n\nTo: [Recipient name]\nSubject: [Letter subject]\n\nDear [Recipient name],\n\n[State the purpose of the letter].\n\n[Include the relevant facts and supporting details].\n\n[State the requested next step and any confirmed deadline].\n\nSincerely,\n[Sender name and role]\n${organization}`,
      signerRoles: [],
    },
    proposal: {
      title: "Project Proposal",
      body: `Prepared by: ${organization}\nPrepared for: [Client name]\n\n## Objective\n[Describe the client's objective].\n\n## Proposed scope\n[List the proposed deliverables, responsibilities and exclusions].\n\n## Schedule\n[Set out the proposed milestones and dates].\n\n## Investment\n[State the confirmed price, currency and payment schedule, or mark pricing to be agreed].\n\n## Next steps\n[Explain how the client can discuss or accept the proposal].\n\nThis proposal describes terms for review; it does not record acceptance.`,
      signerRoles: [],
    },
    invoice: {
      title: "Invoice",
      body: `From: ${organization}\nBill to: [Customer name and billing details]\nInvoice number: [Invoice number]\nIssue date: [Issue date]\nDue date: [Due date or agreed payment terms]\nCurrency: [Currency]\n\n## Items\n[Item description, quantity, unit price and line total]\n\nSubtotal: [Subtotal]\nTax or other agreed charges: [Tax or charges, or confirm none]\nTotal due: [Total due]\n\n## Payment instructions\n[Confirmed payment instructions]\n\nThis document does not collect a payment or confirm that a payment was received.`,
      signerRoles: [],
    },
    policy: {
      title: "Policy",
      body: `${organization}\nPolicy: [Policy name]\nEffective date: [Effective date]\nPolicy owner: [Responsible person or team]\n\n## Purpose and scope\n[Explain why this policy exists and who it applies to].\n\n## Policy requirements\n[State the confirmed rules and expectations].\n\n## Responsibilities\n[Describe the responsibilities of the organization and the people covered].\n\n## Questions and exceptions\n[Describe the confirmed contact and exception process].\n\n## Review\n[State the review schedule or trigger].`,
      signerRoles: [],
    },
    minutes: {
      title: "Meeting Minutes",
      body: `${organization}\nMeeting: [Meeting name]\nDate and time: [Meeting date and time]\nAttendees: [Attendees]\n\n## Agenda\n[Agenda topics]\n\n## Discussion\n[Brief factual summary of discussions]\n\n## Decisions\n[Decisions actually made; distinguish proposals from approved decisions]\n\n## Action items\n[Action, assigned owner and confirmed due date]\n\n## Next meeting\n[Confirmed next meeting, or enter Not scheduled]`,
      signerRoles: [],
    },
    procedure: {
      title: "Operating Procedure",
      body: `${organization}\nProcedure: [Procedure name]\nOwner: [Responsible role]\n\n## Purpose\n[Describe the outcome this procedure achieves].\n\n## Before you start\n[List confirmed prerequisites, equipment and access needed].\n\n## Steps\n1. [First action]\n2. [Next action]\n3. [Final action]\n\n## Completion check\n[Describe how to verify the task is complete].\n\n## Exceptions\n[State when to stop and who to contact for help].`,
      signerRoles: [],
    },
    consent: {
      title: guardian ? "Parent or Guardian Permission" : "Participant Consent",
      body: `Organization: ${organization}\nParticipant: [Participant name]\n${guardian ? "Parent or guardian: [Parent or guardian name]\n" : ""}Activity: [Activity description]\nDate and location: [Activity date and location]\n\n## Information for review\n[Describe the activity, relevant information and any confirmed participation requirements].\n\n## Permission requested\n[State the specific permission sought and its limits].\n\n## Questions and emergency contact\nOrganization contact: [Organization contact]\nEmergency contact: [Emergency contact name and phone]\n\n## Confirmation\n${guardian ? "The parent or guardian" : "The participant"} should review the completed form and have an opportunity to ask questions before signing.\n\nName: ____________________\nSignature: ____________________  Date: ____________________`,
      signerRoles: [guardian ? "Parent or guardian" : "Participant"],
    },
    custom: {
      title: "New Document",
      body: `${organization}\n\n## Purpose\n[Describe the purpose and audience].\n\n## Main content\n[Add the facts, details and sections needed for this document].\n\n## Next steps\n[Describe any actions, owners and confirmed dates, or enter Not applicable].`,
      signerRoles: [],
    },
  };
  const template = templates[kind];
  // The original instructions remain in the composer. Never copy private working
  // notes into the body that will be exported or sent for signatures.
  const body = template.body;
  return { ...template, body, category: kind, source: "starter", missingDetails: findExpressPlaceholders(body).map(marker => marker.slice(1,-1)) };
}

export function parseExpressDraft(raw: unknown): ExpressDraft {
  if (typeof raw !== "string") throw new Error("Missing document response");
  const parsed = expressDraftSchema.parse(JSON.parse(raw));
  if (/<\/?[a-z][^>]*>/i.test(parsed.body) || /\u0000/.test(parsed.body)) throw new Error("Unexpected document markup");
  const normalize = (text: string) => text.replace(/^\[|\]$/g," ").trim().toLowerCase();
  const markers = findExpressPlaceholders(parsed.body).map(marker => marker.slice(1,-1));
  const knownMarkers = new Set(markers.map(normalize));
  const unmatched = parsed.missingDetails.filter(detail => !knownMarkers.has(normalize(detail)))
    .map(detail => {
      const label = detail.replace(/[\[\]\r\n]/g," ").trim();
      if (!label) throw new Error("Missing detail has no usable label");
      return /^\d+(?:[\s,–-]+\d+)*$/.test(label) ? `Required detail ${label}` : label;
    });
  // Keep every unresolved requirement visible in the editable body. This also lets
  // server-side preparation validation prevent a missing-detail panel being bypassed.
  const body = parsed.body + (unmatched.length ? "\n\n## Details to complete before use\n" + Array.from(new Set(unmatched)).map(detail => `[${detail}]`).join("\n") : "");
  const missingDetails = Array.from(new Set(findExpressPlaceholders(body).map(marker => marker.slice(1,-1))));
  if (missingDetails.length > 20) throw new Error("Too many unresolved document details");
  if (body.length > 12000) throw new Error("Document exceeds editable response limit");
  return { ...parsed, body, missingDetails, source: "ai" };
}
