import { createHash } from "node:crypto";
import { deliverableRecipients } from "../shared/flowdocs";

type Recipient = { name: string; email: string; signingToken: string; status: string; signingOrder?: number };
type SignatureDocument = { title: string; message?: string | null; signingMode?: string };

export const SIGNATURE_EMAIL_BATCH_SIZE = 100;
export const SIGNATURE_EMAIL_DEADLINE_MS = 12_000;

/**
 * Each recipient gets a private message and link. Resend's batch endpoint avoids
 * a ten-second wait per signer. One deadline covers every batch and response body.
 * `sent` means accepted by the email provider, not delivered to an inbox.
 */
export async function deliverSignatureRequests(document: SignatureDocument, recipients: Recipient[], reminder = false) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.FLOWDOCS_FROM_EMAIL;
  const publicUrl = process.env.FLOWDOCS_PUBLIC_URL;
  if (!key || !from || !publicUrl) return { mode: "manual" as const, sent: 0, failed: 0 };
  let base: URL;
  try {
    base = new URL(publicUrl);
    if (!["http:", "https:"].includes(base.protocol) || base.username || base.password) throw new Error("Invalid public URL");
  } catch {
    return { mode: "manual" as const, sent: 0, failed: 0 };
  }

  const eligible = deliverableRecipients(recipients, document.signingMode);
  if (!eligible.length) return { mode: "email" as const, sent: 0, failed: 0 };

  const controller = new AbortController();
  let rejectDeadline: (error: Error) => void = () => undefined;
  const deadline = new Promise<never>((_, reject) => { rejectDeadline = reject; });
  const timer = setTimeout(() => {
    controller.abort();
    rejectDeadline(new Error("Signature email delivery timed out"));
  }, SIGNATURE_EMAIL_DEADLINE_MS);
  // Attach the handler immediately, including between requests in large batches.
  void deadline.catch(() => undefined);

  let sent = 0;
  let failed = 0;
  let previousStart = 0;
  // Repeating the initial dispatch reuses its provider request. Explicit reminders
  // get a separate key, with duplicate clicks within one minute coalesced.
  const event = reminder ? `reminder-${Math.floor(Date.now() / 60_000)}` : "request";
  try {
    for (let offset = 0; offset < eligible.length; offset += SIGNATURE_EMAIL_BATCH_SIZE) {
      const batch = eligible.slice(offset, offset + SIGNATURE_EMAIL_BATCH_SIZE);
      if (controller.signal.aborted) { failed += eligible.length - offset; break; }
      // Most documents need a single call; large sets are paced to avoid flooding
      // the provider's account-wide request limit.
      const delay = previousStart ? Math.max(0, 550 - (Date.now() - previousStart)) : 0;
      let pause: ReturnType<typeof setTimeout> | undefined;
      try {
        if (delay) await Promise.race([new Promise<void>(resolve => { pause = setTimeout(resolve, delay); }), deadline]);
        const payload = batch.map(recipient => ({
          from,
          to: [recipient.email],
          subject: (reminder ? "Reminder: signature requested — " : "Signature requested: ") + document.title.replace(/[\r\n]/g, " "),
          text: "Hello " + recipient.name + ",\n\nPlease review and sign the document below.\n\n" +
            (document.message ? document.message + "\n\n" : "") +
            new URL("/sign/" + encodeURIComponent(recipient.signingToken), base).href + "\n\nFlowDocs",
        }));
        const body = JSON.stringify(payload);
        const requestKey = "flowdocs-sign/" + event + "/" + createHash("sha256").update(body).digest("hex");
        previousStart = Date.now();
        const accepted = await Promise.race([
          (async () => {
            const response = await fetch("https://api.resend.com/emails/batch", {
              method: "POST",
              headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "Idempotency-Key": requestKey },
              body,
              signal: controller.signal,
            });
            if (!response.ok) return 0;
            const result = await response.json() as { data?: Array<{ id?: unknown }> };
            if (!Array.isArray(result.data) || result.data.length > batch.length) return 0;
            return new Set(result.data.filter(item => item && typeof item.id === "string" && item.id.length > 0).map(item => item.id)).size;
          })(),
          deadline,
        ]);
        sent += accepted;
        failed += batch.length - accepted;
      } catch {
        failed += batch.length;
      } finally {
        if (pause) clearTimeout(pause);
      }
    }
    return { mode: "email" as const, sent, failed };
  } finally {
    clearTimeout(timer);
  }
}
