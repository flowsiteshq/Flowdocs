import { deliverableRecipients } from "../shared/flowdocs";
type Recipient = { name: string; email: string; signingToken: string; status: string; signingOrder?:number };
export async function deliverSignatureRequests(document: { title: string; message?: string | null; signingMode?:string }, recipients: Recipient[], reminder=false) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.FLOWDOCS_FROM_EMAIL;
  const publicUrl = process.env.FLOWDOCS_PUBLIC_URL;
  if (!key || !from || !publicUrl) return { mode: "manual" as const, sent: 0, failed: 0 };
  const base = new URL(publicUrl);
  let sent = 0, failed = 0;
  for (const recipient of deliverableRecipients(recipients,document.signingMode)) {
    const link = new URL("/sign/" + encodeURIComponent(recipient.signingToken), base).href;
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [recipient.email], subject: (reminder?"Reminder: signature requested — ":"Signature requested: ") + document.title.replace(/[\r\n]/g," "), text: "Hello " + recipient.name + ",\n\nPlease review and sign the document below.\n\n" + (document.message ? document.message + "\n\n" : "") + link + "\n\nFlowDocs" }),
        signal: AbortSignal.timeout(10000),
      });
      if (response.ok) sent++; else failed++;
    } catch { failed++; }
  }
  return { mode: "email" as const, sent, failed };
}
