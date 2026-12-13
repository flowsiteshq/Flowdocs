import { requestExpressDraft } from "./expressDocuments";
import type { ExpressCategory, ExpressInput } from "../shared/expressDocuments";

type SmokeCase = { id: string; category: ExpressCategory; prompt: string; facts: Record<string, RegExp> };
export type ExpressSmokeReport = {
  caseId: string;
  status: "complete" | "incomplete" | "timeout";
  elapsedMs: number;
  characterCount: number;
  requiredFactChecks: Record<string, boolean>;
};

// Fixed fictional fixtures only. Never load account, contact, document or billing data.
const cases: SmokeCase[] = [
  {
    id: "letter", category: "letter",
    prompt: "Write a concise business welcome letter, dated January 15, 2027. Sender: Casey Morgan, Operations Manager, Example Harbor Studio, 10 Example Street, Example City. Recipient: Alex Rivera, Director, Example Elm Society. Subject: Orientation appointment. Confirm orientation at Example Harbor Studio on February 2, 2027 at 10:00 AM. Ask Alex to reply to team@example.test by January 22, 2027. Warm professional tone, approximately 150 words. No signature field is needed; close with Casey's typed name and role. This is a fictional QA document; all needed facts are supplied. Do not add new commitments or legal terms.",
    facts: { sender: /Casey\s+Morgan/i, recipient: /Alex\s+Rivera/i, organization: /Example\s+Harbor\s+Studio/i, eventDate: /(?:February|Feb\.?)\s+2,?\s+2027|2027-02-02|2\s+(?:February|Feb\.?),?\s+2027/i, time: /10(?::00)?\s*(?:AM|a\.m\.)/i, replyAddress: /team@example\.test/i },
  },
  {
    id: "agreement", category: "agreement",
    prompt: "Create a concise general service agreement from these confirmed fictional facts, with signature lines for both parties. Effective date January 15, 2027. Provider Example Cedar Design LLC; client Example Birch Bakery LLC. Provider will design and deliver one three-page brochure website, including home, about and contact pages, with responsive layout and one contact form. Client supplies text, photos and feedback by January 22, 2027. Final delivery March 1, 2027. Total fixed fee $900 USD: $450 at acceptance and $450 on final delivery. One revision round is included if requested within seven days after delivery. Hosting, domain renewal and ongoing maintenance are excluded. Additional scope requires a separately agreed written quote. Either party may cancel by written notice to project@example.test; client pays for documented completed work up to the $900 maximum, amounts already paid are credited, and any unused balance is refunded. After full payment, the client owns the custom final deliverables; provider retains reusable pre-existing tools. No automatic renewal, late fees, arbitration, liability waiver, state-law provisions or governing-law clause are requested. Acceptance is by the parties' future signatures; do not fill their signature dates. This is a fictional QA draft for review, all material terms for this general scope are supplied. Aim for 350 words and no invented terms.",
    facts: { provider: /Example\s+Cedar\s+Design/i, client: /Example\s+Birch\s+Bakery/i, total: /900/, installment: /450/, scope: /(?:three|3)[-\s]+page/i, deadline: /(?:March|Mar\.?)\s+1,?\s+2027|2027-03-01|1\s+(?:March|Mar\.?),?\s+2027/i, signatures: /signature/i },
  },
  {
    id: "invoice", category: "invoice",
    prompt: "Create invoice INV-QA-104. Seller Example Cedar Design LLC, 10 Example Lane, Example City. Customer Example Birch Bakery LLC, 20 Example Road, Example City. Issue date January 15, 2027; due February 1, 2027. Currency USD. Line 1: three hours of website design at $150 per hour, line total $450. Line 2: one logo design at $200, line total $200. Subtotal $650; no tax or other charges apply; amount due $650. Pay by check payable to Example Cedar Design LLC and mail it to the seller address above. No late fees or signature fields. Payment has not been received; do not mark it paid. Use these fictional QA facts only, all required invoice details are supplied.",
    facts: { reference: /INV-QA-104/, seller: /Example\s+Cedar\s+Design/i, customer: /Example\s+Birch\s+Bakery/i, lineOne: /450/, lineTwo: /200/, total: /650/, currency: /USD|US\s*dollars?/i },
  },
  {
    id: "guardian_consent", category: "consent",
    prompt: "Create a one-event parent or guardian permission form using these fictional QA facts. Parent/guardian Morgan Park, child participant Taylor Park age 10. Organizer Example Compass Club. Activity: supervised science museum exhibits on February 5, 2027, 9 AM to 12 PM at Example Science Center, 10 Learning Way, Example City. Parent brings and collects the child at the center. Club staff supervise the visit. Participation is free. Organizer contact Casey Morgan, team@example.test, 202-555-0140. Emergency contact Morgan Park, 202-555-0106. Permission is limited to this visit; it does not authorize medical treatment, photos, recurring participation or a release of legal rights. The parent may withdraw permission before the visit by contacting the organizer. Include an opportunity to ask questions and blank future signature and signature-date lines for the parent/guardian only. Do not add liability releases, warranties or state-specific language. These are all the confirmed terms; no other details are required for this general permission draft.",
    facts: { guardian: /Morgan\s+Park/i, participant: /Taylor\s+Park/i, organizer: /Example\s+Compass\s+Club/i, activityDate: /(?:February|Feb\.?)\s+5,?\s+2027|2027-02-05|5\s+(?:February|Feb\.?),?\s+2027/i, emergencyPhone: /202[\s().-]*555[\s.-]*0106/, signature: /signature/i },
  },
];

/** Opt-in, bounded production diagnostic. Returns metrics, never document content. */
export async function runExpressSmokeTest(): Promise<ExpressSmokeReport[]> {
  if (process.env.KAI_EXPRESS_SMOKE_TEST !== "true") return [];
  const model = process.env.KAI_EXPRESS_MODEL || process.env.KAI_MODEL || null;
  const configured = Boolean(process.env.OPENAI_API_KEY && model);
  const reports: ExpressSmokeReport[] = new Array(cases.length);
  let next = 0;
  const worker = async () => {
    while (next < cases.length) {
      const index = next++, sample = cases[index], started = Date.now();
      let report: ExpressSmokeReport;
      try {
        if (!configured) throw new Error("missing_configuration");
        const input: ExpressInput = { prompt: sample.prompt, category: sample.category, mode: "ai", workflowId: `00000000-0000-4000-8000-${String(index+1).padStart(12,"0")}` };
        const draft = await requestExpressDraft(input, "");
        const text = draft.title + "\n" + draft.body;
        const requiredFactChecks: Record<string,boolean> = Object.fromEntries(Object.entries(sample.facts).map(([name, pattern]) => [name, pattern.test(text)]));
        requiredFactChecks.category = draft.category === sample.category;
        requiredFactChecks.noMissingDetails = draft.missingDetails.length === 0;
        requiredFactChecks.signatureRoles = sample.id === "guardian_consent" ? draft.signerRoles.length === 1 && /parent|guardian/i.test(draft.signerRoles[0]) : sample.id === "agreement" ? draft.signerRoles.length === 2 : draft.signerRoles.length === 0;
        report = { caseId: sample.id, status: Object.values(requiredFactChecks).every(Boolean) ? "complete" : "incomplete", elapsedMs: Date.now()-started, characterCount: draft.body.length, requiredFactChecks };
      } catch (error) {
        report = { caseId: sample.id, status: error instanceof Error && error.message === "express_timeout" ? "timeout" : "incomplete", elapsedMs: Date.now()-started, characterCount: 0, requiredFactChecks: { configurationPresent: configured, validatedResponse: false } };
      }
      reports[index] = report;
      console.info("KAI_EXPRESS_SMOKE " + JSON.stringify(report));
    }
  };
  // At most two synthetic provider requests run at a time; normal request handling remains available.
  await Promise.all([worker(), worker()]);
  console.info("KAI_EXPRESS_SMOKE_SUMMARY " + JSON.stringify({ model, complete: reports.filter(report => report.status === "complete").length, incomplete: reports.filter(report => report.status === "incomplete").length, timeouts: reports.filter(report => report.status === "timeout").length, maxElapsedMs: Math.max(...reports.map(report => report.elapsedMs)) }));
  return reports;
}
