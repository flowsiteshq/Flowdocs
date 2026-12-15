import type { Express, Request } from "express";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, getDocumentDetail } from "./db";
import { users, documents, documentStudioDrafts, documentRecipients, documentFields, documentEvents } from "../drizzle/schema";
import { storagePut } from "./storage";
import { buildStudioPdf } from "./studioPdf";

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const inputSchema = z.object({
  reference: z.string().regex(/^FS-[0-9]+-[a-f0-9]{64}$/),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(20).max(30000),
  customerName: z.string().trim().min(1).max(120),
  customerEmail: z.string().email().max(320)
});
const verifySchema = inputSchema.extend({ documentId: z.number().int().positive(), fileKey: z.string().min(1).max(512) });

export function authorizedFlowSitesRequest(req: Pick<Request, "get">, secret = process.env.FLOWSITES_AGREEMENT_SECRET) {
  const supplied = req.get("authorization") || "";
  return !!secret && secret.length >= 32 && timingSafeEqual(Buffer.from(sha(supplied)), Buffer.from(sha("Bearer " + secret)));
}

export function signaturesMatch(detail: Awaited<ReturnType<typeof getDocumentDetail>>, expectedEmails: string[], fileKey: string) {
  if (!detail || detail.document.status !== "completed" || !detail.document.completedAt || !detail.document.completionKey || detail.document.fileKey !== fileKey) return false;
  const emails = expectedEmails.map(x => x.toLowerCase());
  return detail.recipients.length === emails.length && emails.every(email => {
    const recipient = detail.recipients.find(r => r.email.toLowerCase() === email);
    return !!recipient && recipient.status === "signed" && !!recipient.signedAt &&
      detail.fields.some(f => f.recipientId === recipient.id && f.fieldType === "signature" && f.isRequired && !!f.value);
  });
}

async function ownerWorkspace() {
  const email = (process.env.FLOWSITES_AGREEMENT_OWNER_EMAIL || process.env.FLOWDOCS_PLATFORM_ADMIN_EMAIL || process.env.FLOWDOCS_OWNER_EMAIL || "").trim().toLowerCase();
  const db = await getDb();
  if (!db || !email) throw new Error("Integration workspace not configured");
  const matching = await db.select().from(users).where(eq(users.email, email));
  const owners = matching.filter(u => u.role === "admin");
  if (owners.length !== 1) throw new Error("Integration workspace must have exactly one configured owner");
  return { db, owner: owners[0], email };
}

/** Internal service API. Never sends documents or creates charges; normal FlowDocs review/send remains mandatory. */
export function registerFlowSitesAgreements(app: Express) {
  app.get("/api/integrations/flowsites/health", async (req,res) => {
    res.set("Cache-Control","no-store");
    if(!authorizedFlowSitesRequest(req))return res.status(401).json({error:"Unauthorized"});
    try { await ownerWorkspace(); return res.json({status:"ready"}); }
    catch { return res.status(503).json({status:"workspace_unavailable"}); }
  });
  app.post("/api/integrations/flowsites/agreement", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!authorizedFlowSitesRequest(req)) return res.status(401).json({error:"Unauthorized"});
    const parsed = inputSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({error:"Invalid agreement"});
    const input = parsed.data;
    try {
      const { db, owner, email } = await ownerWorkspace();
      if (input.customerEmail.toLowerCase() === email) return res.status(400).json({error:"Customer and provider must have distinct emails"});
      if (!input.reference.endsWith(sha(input.body))) return res.status(400).json({error:"Agreement fingerprint does not match"});
      const title = input.title + " (" + input.reference + ")";
      const signers = [{name:input.customerName,email:input.customerEmail.toLowerCase()}, {name:"FlowSites authorized representative",email}];
      const pdf = await buildStudioPdf(title, input.body, undefined, signers.map(r => r.name));
      const result = await db.transaction(async tx => {
        // Serialize retries against the configured workspace and reuse the exact immutable draft.
        await tx.select({id:users.id}).from(users).where(eq(users.id,owner.id)).for("update");
        const existing = await tx.select().from(documents).where(and(eq(documents.ownerId,owner.id),eq(documents.title,title)));
        for (const doc of existing) {
          const [draft] = await tx.select().from(documentStudioDrafts).where(eq(documentStudioDrafts.documentId,doc.id));
          if (draft?.body === input.body && doc.fileKey && doc.status !== "void" && doc.status !== "declined") return {documentId:doc.id,fileKey:doc.fileKey,status:doc.status};
        }
        const [created] = await tx.insert(documents).values({ownerId:owner.id,title,status:"draft",pageCount:pdf.pageCount,draftSigners:signers.map(r=>({role:r.name.slice(0,60)}))});
        const id = Number(created.insertId);
        const file = await storagePut(`${owner.id}/documents/${id}/studio-${randomUUID()}.pdf`,Buffer.from(pdf.bytes),"application/pdf");
        await tx.update(documents).set({fileKey:file.key,fileUrl:file.url}).where(eq(documents.id,id));
        await tx.insert(documentStudioDrafts).values({documentId:id,ownerId:owner.id,body:input.body});
        await tx.insert(documentRecipients).values(signers.map((r,i)=>({...r,documentId:id,signingOrder:i+1,signingToken:randomUUID().replace(/-/g,"")})));
        await tx.insert(documentFields).values(pdf.signingFields.map(f=>({...f,documentId:id})));
        await tx.insert(documentEvents).values({documentId:id,actorName:"FlowSites integration",eventType:"created",detail:"Agreement imported from an approved proposal; review before sending."});
        return {documentId:id,fileKey:file.key,status:"draft"};
      });
      return res.json(result);
    } catch { return res.status(503).json({error:"Agreement could not be prepared. Check integration configuration and retry."}); }
  });
  app.post("/api/integrations/flowsites/verify", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!authorizedFlowSitesRequest(req)) return res.status(401).json({error:"Unauthorized"});
    const parsed = verifySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({error:"Invalid agreement reference"});
    try {
      const {db,owner,email} = await ownerWorkspace();
      const input = parsed.data;
      const detail = await getDocumentDetail(owner.id,input.documentId);
      const [draft] = await db.select().from(documentStudioDrafts).where(and(eq(documentStudioDrafts.documentId,input.documentId),eq(documentStudioDrafts.ownerId,owner.id)));
      const matches = !!detail && detail.document.title === input.title + " (" + input.reference + ")" && draft?.body === input.body && input.reference.endsWith(sha(input.body)) && detail.document.fileKey === input.fileKey;
      return res.json({status:matches?detail!.document.status:"changed",signed:matches && signaturesMatch(detail,[input.customerEmail,email],input.fileKey)});
    } catch { return res.status(503).json({error:"Unable to verify agreement"}); }
  });
}
