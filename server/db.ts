import { workspaceActorName } from "./workspaceActor";
import { enqueueCompletionEmails, processCompletionEmails } from "./completionEmails";
import { remainingTemplateMarkers } from "../shared/studioTemplateFill";
import { findExpressPlaceholders } from "../shared/expressDocuments";
import { draftAssignmentError, draftSignersSchema, resolveFieldSigner, missingSignerFields, type DraftSigner } from "../shared/draftSigners";
import { brandKitSchema } from "../shared/brandKit";
import { sealPlacementsSchema, type SealPlacement } from "../shared/sealPlacement";
import { renderDraftLayoutPreview } from "./draftLayoutPreview";
import { normalizePayerEmail } from "../shared/pay";
import { trialSendError } from "../shared/trial";
import { isFieldGeometryInBounds } from "../shared/fieldGeometry";
import { and, asc, desc, eq, inArray, or, gte, lt, count, isNotNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  contacts,
  documents,
  documentEvents,
  documentStudioDrafts,
  documentFields,
  documentSealLayouts,
  workspaceBrandKits,
  documentRecipients,
  documentTemplates,
  InsertDocument,
  InsertUser,
  notifications,
  teamMembers,
  users,
  workspacePreferences,
  payRequests,
} from "../drizzle/schema";
import { ENV } from "./_core/env";
import { storagePut, storageRead } from "./storage";
import { deliverSignatureRequests } from "./email";
import { buildSignedPdf } from "./signedPdf";
import { notificationForDocumentEvent } from "../shared/notificationProjection";
import { monthlyUsageWindow, planLimitError, type PlanId } from "../shared/plans";
import { canSignInSequence, fieldAssignmentError, recipientRoutingError } from "../shared/flowdocs";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

async function createdRow<T>(table: any, id: number): Promise<T | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(table).where(eq(table.id, id)).limit(1);
  return result[0] as T | undefined;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) return;
  const values: InsertUser = { openId: user.openId, lastSignedIn: user.lastSignedIn ?? new Date() };
  const updateSet: Record<string, unknown> = { lastSignedIn: values.lastSignedIn };
  for (const field of ["name", "email", "loginMethod"] as const) {
    if (user[field] !== undefined) {
      values[field] = user[field] ?? null;
      updateSet[field] = user[field] ?? null;
    }
  }
  values.role = user.role ?? (user.openId === ENV.ownerOpenId ? "admin" : "user");
  if (user.role !== undefined || user.openId === ENV.ownerOpenId) updateSet.role = values.role;
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

export async function listDocumentsForOwner(ownerId: number) {
  const db = await getDb();
  if (!db) return [];
  const ownerDocuments = await db.select().from(documents).where(eq(documents.ownerId, ownerId)).orderBy(desc(documents.updatedAt));
  if (!ownerDocuments.length) return [];
  const recipients = await db.select().from(documentRecipients).where(inArray(documentRecipients.documentId, ownerDocuments.map(document => document.id)));
  return ownerDocuments.map(document => ({ ...document, recipients: recipients.filter(recipient => recipient.documentId === document.id) }));
}

type NotificationCategory = "signing" | "document" | "workspace";

async function createFlowdocsNotification(ownerId: number, input: { documentId?: number; category: NotificationCategory; title: string; detail: string; destination?: string }) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.insert(notifications).values({ ownerId, documentId: input.documentId, category: input.category, title: input.title, detail: input.detail, destination: input.destination });
  return createdRow<typeof notifications.$inferSelect>(notifications, Number(result[0].insertId));
}

export async function listNotificationsForOwner(ownerId: number) {
  const db = await getDb();
  if (!db) return [];
  let result = await db.select().from(notifications).where(eq(notifications.ownerId, ownerId)).orderBy(desc(notifications.createdAt));
  if (result.length) return result;
  const ownerDocuments = await db.select().from(documents).where(eq(documents.ownerId, ownerId));
  if (!ownerDocuments.length) return [];
  const events = await db.select().from(documentEvents).where(inArray(documentEvents.documentId, ownerDocuments.map(document => document.id))).orderBy(desc(documentEvents.createdAt));
  if (!events.length) return [];
  await db.insert(notifications).values(events.slice(0, 20).map(event => ({ ownerId, documentId: event.documentId, ...notificationForDocumentEvent(event, event.documentId) })));
  result = await db.select().from(notifications).where(eq(notifications.ownerId, ownerId)).orderBy(desc(notifications.createdAt));
  return result;
}

export async function markNotificationReadForOwner(ownerId: number, notificationId: number) {
  const db = await getDb();
  if (!db) return undefined;
  await db.update(notifications).set({ isRead: true }).where(and(eq(notifications.id, notificationId), eq(notifications.ownerId, ownerId)));
  return (await db.select().from(notifications).where(and(eq(notifications.id, notificationId), eq(notifications.ownerId, ownerId))).limit(1))[0];
}

export async function markAllNotificationsReadForOwner(ownerId: number) {
  const db = await getDb();
  if (!db) return [];
  await db.update(notifications).set({ isRead: true }).where(eq(notifications.ownerId, ownerId));
  return listNotificationsForOwner(ownerId);
}

export async function createDocument(input: InsertDocument) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.insert(documents).values(input);
  const documentId = Number(result[0].insertId);
  await db.insert(documentEvents).values({ documentId, actorName: workspaceActorName(input.ownerId), eventType: "created", detail: "Document created" });
  await createFlowdocsNotification(input.ownerId, { documentId, ...notificationForDocumentEvent({ eventType: "created", detail: "Document created" }, documentId) });
  return createdRow<typeof documents.$inferSelect>(documents, documentId);
}

export async function createGuidedDocument(input: InsertDocument & { intent?: string; firstRecipient?: { name: string; email: string } }) {
  const document = await createDocument(input);
  if (!document) return undefined;
  const db = await getDb();
  if (!db) return document;
  if (input.intent?.trim()) {
    await db.insert(documentEvents).values({ documentId: document.id, actorName: workspaceActorName(input.ownerId), eventType: "brief_captured", detail: `Document brief captured: ${input.intent.trim()}` });
    await createFlowdocsNotification(input.ownerId, { documentId: document.id, ...notificationForDocumentEvent({ eventType: "brief_captured", detail: "Document brief captured" }, document.id) });
  }
  if (input.firstRecipient) {
    await addRecipients(input.ownerId, document.id, [{ ...input.firstRecipient, signingOrder: 1 }]);
  }
  return document;
}

export async function getDocumentDetail(ownerId: number, documentId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const document = (await db.select().from(documents).where(and(eq(documents.id, documentId), eq(documents.ownerId, ownerId))).limit(1))[0];
  if (!document) return undefined;
  const [recipients, fields, events] = await Promise.all([
    db.select().from(documentRecipients).where(eq(documentRecipients.documentId, documentId)).orderBy(asc(documentRecipients.signingOrder)),
    db.select().from(documentFields).where(eq(documentFields.documentId, documentId)),
    db.select().from(documentEvents).where(eq(documentEvents.documentId, documentId)).orderBy(desc(documentEvents.createdAt)),
  ]);
  return { document, recipients, fields, events };
}

export async function updateDocumentStatus(ownerId: number, documentId: number, status: "draft" | "pending" | "completed" | "declined" | "void", event: { actorName: string; eventType: string; detail: string }) {
  const db = await getDb();
  if (!db) return undefined;
  const existing = await getDocumentDetail(ownerId, documentId);
  if (!existing) return undefined;
  await db.update(documents).set({ status, sentAt: status === "pending" ? new Date() : existing.document.sentAt, completedAt: status === "completed" ? new Date() : existing.document.completedAt }).where(eq(documents.id, documentId));
  await db.insert(documentEvents).values({ documentId, actorName: event.actorName, eventType: event.eventType, detail: event.detail });
  await createFlowdocsNotification(ownerId, { documentId, ...notificationForDocumentEvent(event, documentId) });
  return getDocumentDetail(ownerId, documentId);
}

export async function resendDocument(ownerId: number, documentId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const existing = await getDocumentDetail(ownerId, documentId);
  if (!existing) return undefined;
  if (existing.document.status !== "pending") throw new Error("Only pending requests can be resent");
  await db.insert(documentEvents).values({ documentId, actorName: workspaceActorName(ownerId), eventType: "resent", detail: "Signature request delivery requested for outstanding recipients" });
  await createFlowdocsNotification(ownerId, { documentId, ...notificationForDocumentEvent({ eventType: "resent", detail: "Signature request delivery requested for outstanding recipients" }, documentId) });
  return getDocumentDetail(ownerId, documentId);
}

export async function attachDocumentFile(ownerId: number, documentId: number, file: { fileKey: string; fileUrl: string; pageCount?: number }) {
  const db = await getDb();
  if (!db) return undefined;
  const existing = await getDocumentDetail(ownerId, documentId);
  if (!existing) return undefined;
  if (existing.document.status !== "draft") throw new Error("Only draft documents can be edited");
  await db.transaction(async tx=>{
    const [draft]=await tx.select().from(documents).where(and(eq(documents.id,documentId),eq(documents.ownerId,ownerId))).for("update");
    if(!draft||draft.status!=="draft")throw new Error("Only draft documents can be edited");
    await tx.update(payRequests).set({enabled:false,stripeAccountId:null}).where(and(eq(payRequests.documentId,documentId),eq(payRequests.ownerId,ownerId)));
    // Coordinates, source text, and artwork belong to the old PDF. Keeping them
    // after a replacement could send fields on the wrong page or stale content.
    await tx.delete(documentFields).where(eq(documentFields.documentId,documentId));
    await tx.delete(documentStudioDrafts).where(and(eq(documentStudioDrafts.documentId,documentId),eq(documentStudioDrafts.ownerId,ownerId)));
    await tx.delete(documentSealLayouts).where(eq(documentSealLayouts.documentId,documentId));
    await tx.update(documents).set(file).where(and(eq(documents.id,documentId),eq(documents.ownerId,ownerId)));
  });
  await db.insert(documentEvents).values({ documentId, actorName: workspaceActorName(ownerId), eventType: "file_uploaded", detail: "Document PDF uploaded" });
  await createFlowdocsNotification(ownerId, { documentId, ...notificationForDocumentEvent({ eventType: "file_uploaded", detail: "Document PDF uploaded" }, documentId) });
  return getDocumentDetail(ownerId, documentId);
}

export async function getDocumentSealLayout(ownerId:number,documentId:number){
  const db=await getDb();if(!db)return undefined;
  const [row]=await db.select().from(documentSealLayouts).where(and(eq(documentSealLayouts.ownerId,ownerId),eq(documentSealLayouts.documentId,documentId))).limit(1);
  return row?{...row,brand:brandKitSchema.parse(row.brand),placements:sealPlacementsSchema.parse(row.placements)}:undefined;
}
export async function saveDocumentFields(ownerId: number, documentId: number, fields: Array<{ draftSignerOrder?:number; fieldType: "signature" | "initials" | "date" | "text"; label: string; isRequired: boolean; page: number; x: number; y: number; width: number; height: number }>, sealPlacements?:SealPlacement[], expectedFileKey?:string, draftSigners?:DraftSigner[], signingMode?:"parallel"|"sequential") {
  const db = await getDb();
  if (!db) throw Error("Workspace unavailable");
  const saved=await db.transaction(async tx=>{
    const [document]=await tx.select().from(documents).where(and(eq(documents.id,documentId),eq(documents.ownerId,ownerId))).for("update");
    if(!document||document.status!=="draft")throw Error("Only draft documents can be edited");
    if(expectedFileKey&&document.fileKey!==expectedFileKey)throw Error("The PDF changed. Reload before editing.");
    if(fields.some(field=>field.page<1||field.page>document.pageCount||!isFieldGeometryInBounds(field)))throw Error("Field position is outside the source document");
    if(draftSigners){
      const parsed=draftSignersSchema.parse(draftSigners);
      const existingRecipients=await tx.select().from(documentRecipients).where(eq(documentRecipients.documentId,documentId));
      if(existingRecipients.some(r=>r.signingOrder>parsed.length))throw Error("Keep existing recipients or edit their routing before reducing signers.");
      const error=draftAssignmentError(parsed,fields.map(f=>f.draftSignerOrder??1));
      if(error)throw Error(error);
      await tx.update(documents).set({draftSigners:parsed,...(signingMode?{signingMode}:{})}).where(eq(documents.id,documentId));
    }
    if(sealPlacements!==undefined){
      const placements=sealPlacementsSchema.parse(sealPlacements);
      if(placements.some(p=>p.page>document.pageCount))throw Error("Seal page is outside the document");
      const [prior]=await tx.select().from(documentSealLayouts).where(and(eq(documentSealLayouts.documentId,documentId),eq(documentSealLayouts.ownerId,ownerId))).limit(1);
      if(placements.length){
        if(!document.fileKey||!document.fileUrl)throw Error("Attach a PDF before adding a company seal");
        const baseKey=prior?.baseKey??document.fileKey,baseUrl=prior?.baseUrl??document.fileUrl;
        const [savedBrand]=prior?[]:await tx.select().from(workspaceBrandKits).where(eq(workspaceBrandKits.userId,ownerId)).limit(1);
        const brand=brandKitSchema.parse(prior?.brand??savedBrand);
        const bytes=await renderDraftLayoutPreview(await storageRead(baseKey),brand,placements);
        const prefix=baseKey.includes("/studio-")?"studio-sealed":"sealed";
        const file=await storagePut(`${ownerId}/documents/${documentId}/${prefix}.pdf`,Buffer.from(bytes),"application/pdf");
        const values={documentId,ownerId,baseKey,baseUrl,brand,placements};
        await tx.insert(documentSealLayouts).values(values).onDuplicateKeyUpdate({set:{brand,placements}});
        await tx.update(documents).set({fileKey:file.key,fileUrl:file.url}).where(eq(documents.id,documentId));
      }else if(prior){
        await tx.update(documents).set({fileKey:prior.baseKey,fileUrl:prior.baseUrl}).where(eq(documents.id,documentId));
        await tx.delete(documentSealLayouts).where(eq(documentSealLayouts.documentId,documentId));
      }
      if(placements.length||prior)await tx.insert(documentEvents).values({documentId,actorName:workspaceActorName(ownerId),eventType:"fields_updated",detail:`${placements.length} decorative branding placement(s) saved`});
    }
    await tx.delete(documentFields).where(eq(documentFields.documentId,documentId));
    if(fields.length)await tx.insert(documentFields).values(fields.map(field=>({...field,documentId})));
    await tx.insert(documentEvents).values({documentId,actorName:workspaceActorName(ownerId),eventType:"fields_updated",detail:`${fields.length} signing field(s) prepared`});
    return tx.select().from(documentFields).where(eq(documentFields.documentId,documentId));
  });
  try{await createFlowdocsNotification(ownerId,{documentId,...notificationForDocumentEvent({eventType:"fields_updated",detail:`${fields.length} signing field(s) prepared`},documentId)});}catch{console.warn("Fields saved; notification projection deferred")}
  return saved;
}

export async function addRecipients(ownerId: number, documentId: number, recipients: Array<{ name: string; email: string; signingOrder: number }>) {
  const db = await getDb();
  if (!db) return [];
  const routingError = recipientRoutingError(recipients);
  if (routingError) throw new Error(routingError);
  const saved = await db.transaction(async tx => {
    // Share the same document lock as sending. A late recipient edit must never
    // replace live signing tokens after a send has made the request active.
    const [document] = await tx.select().from(documents).where(and(eq(documents.id, documentId), eq(documents.ownerId, ownerId))).for("update");
    if (!document) return null;
    if (document.status !== "draft") throw new Error("Only draft documents can be edited");
    await tx.delete(documentRecipients).where(eq(documentRecipients.documentId, documentId));
    if (recipients.length) await tx.insert(documentRecipients).values(recipients.map(recipient => ({ ...recipient, documentId, signingToken: crypto.randomUUID().replace(/-/g, "") })));
    const savedRecipients = await tx.select().from(documentRecipients).where(eq(documentRecipients.documentId, documentId)).orderBy(asc(documentRecipients.signingOrder));
    if (savedRecipients[0]) await tx.update(documentFields).set({ recipientId: savedRecipients[0].id }).where(eq(documentFields.documentId, documentId));
    await tx.insert(documentEvents).values({ documentId, actorName: workspaceActorName(ownerId), eventType: "recipients_updated", detail: `${recipients.length} recipient${recipients.length === 1 ? "" : "s"} configured` });
    return savedRecipients;
  });
  if (!saved) return [];
  try { await createFlowdocsNotification(ownerId, { documentId, ...notificationForDocumentEvent({ eventType: "recipients_updated", detail: `${recipients.length} recipient${recipients.length === 1 ? "" : "s"} configured` }, documentId) }); }
  catch { console.warn("Recipients saved; notification projection deferred"); }
  return saved;
}

export async function assignDocumentFields(ownerId: number, documentId: number, assignments: Array<{ fieldId: number; signingOrder: number }>) {
  const db = await getDb();
  if (!db) return [];
  const document = await getDocumentDetail(ownerId, documentId);
  if (!document) return [];
  if (document.document.status !== "draft") throw new Error("Only draft documents can be edited");
  const recipientByOrder = new Map(document.recipients.map(recipient => [recipient.signingOrder, recipient.id]));
  const assignmentError = fieldAssignmentError(document.fields.map(field => field.id), assignments, Array.from(recipientByOrder.keys()));
  if (assignmentError) throw new Error(assignmentError);
  for (const assignment of assignments) {
    const recipientId = recipientByOrder.get(assignment.signingOrder);
    if (recipientId) await db.update(documentFields).set({ recipientId }).where(and(eq(documentFields.id, assignment.fieldId), eq(documentFields.documentId, documentId)));
  }
  return db.select().from(documentFields).where(eq(documentFields.documentId, documentId));
}

export async function countMonthlySends(ownerId: number) {
  const db = await getDb();
  if (!db) throw new Error("Workspace unavailable");
  const { start, end } = monthlyUsageWindow();
  const [row] = await db.select({ total: count() }).from(documents).where(and(eq(documents.ownerId, ownerId), gte(documents.sentAt, start), lt(documents.sentAt, end)));
  return Number(row?.total ?? 0);
}

export async function countLifetimeSends(ownerId:number){
  const db=await getDb();if(!db)throw new Error("Workspace unavailable");
  const [row]=await db.select({total:count()}).from(documents).where(and(eq(documents.ownerId,ownerId),isNotNull(documents.sentAt)));
  return Number(row?.total??0);
}

export async function sendDocument(ownerId: number, documentId: number, message: string | undefined, recipients: Array<{ name: string; email: string; signingOrder: number }>, fieldAssignments: Array<{ fieldId: number; signingOrder: number }>, planId?: PlanId, introductory=false, signingMode:"parallel"|"sequential"="parallel", paymentAccountId:string|null=null) {
  const db = await getDb();
  if (!db) throw new Error("Workspace unavailable");
  const sent = await db.transaction(async tx => {
    // Serialize sends for this owner so concurrent requests cannot exceed the allowance.
    const [owner] = await tx.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).for("update");
    if (!owner) return false;
    const [document] = await tx.select().from(documents).where(and(eq(documents.id, documentId), eq(documents.ownerId, ownerId))).for("update");
    if (!document) return false;
    if (!document.fileUrl) throw new Error("Attach a source PDF before sending this document");
    if (document.status !== "draft") throw new Error("Only a draft document can be sent; use resend for an existing request");
    if(document.fileKey?.includes("/studio-")){
      const [studio]=await tx.select().from(documentStudioDrafts).where(and(eq(documentStudioDrafts.documentId,documentId),eq(documentStudioDrafts.ownerId,ownerId))).limit(1);
      if(studio&&(remainingTemplateMarkers(studio.body,studio.templateFill?.templateId).length||findExpressPlaceholders(studio.body).length))throw new Error("Complete the marked document details in Document Studio before sending.");
    }
    const [payment]=await tx.select().from(payRequests).where(and(eq(payRequests.documentId,documentId),eq(payRequests.ownerId,ownerId))).for("update");
    if(payment?.enabled&&(!paymentAccountId||payment.stripeAccountId!==paymentAccountId||!recipients.some(r=>normalizePayerEmail(r.email)===payment.payerEmail)))throw new Error("Payment terms changed. Review the document before sending.");
    const fields = await tx.select().from(documentFields).where(eq(documentFields.documentId, documentId));
    if (!fields.length) throw new Error("Add at least one required field before sending this document");
    const routingError = recipientRoutingError(recipients);
    if (routingError) throw new Error(routingError);
    const assignmentError = fieldAssignmentError(fields.map(field => field.id), fieldAssignments, recipients.map(recipient => recipient.signingOrder));
    if (assignmentError) throw new Error(assignmentError);
    if(document.draftSigners&&missingSignerFields(recipients.length,fieldAssignments.map(a=>a.signingOrder)).length)throw new Error("Assign at least one field to every signer before sending.");
    const now = new Date();
    if(introductory){
      const [row]=await tx.select({total:count()}).from(documents).where(and(eq(documents.ownerId,ownerId),isNotNull(documents.sentAt)));
      const error=trialSendError(Number(row?.total??0),recipients.length);
      if(error)throw new Error(error);
    }
    if (planId) {
      const { start, end } = monthlyUsageWindow(now);
      const [row] = await tx.select({ total: count() }).from(documents).where(and(eq(documents.ownerId, ownerId), gte(documents.sentAt, start), lt(documents.sentAt, end)));
      const error = planLimitError(planId, Number(row?.total ?? 0), recipients.length);
      if (error) throw new Error(error);
    }
    await tx.delete(documentRecipients).where(eq(documentRecipients.documentId, documentId));
    await tx.insert(documentRecipients).values(recipients.map(recipient => ({ ...recipient, documentId, signingToken: crypto.randomUUID().replace(/-/g, "") })));
    const saved = await tx.select().from(documentRecipients).where(eq(documentRecipients.documentId, documentId));
    const recipientByOrder = new Map(saved.map(recipient => [recipient.signingOrder, recipient.id]));
    for (const assignment of fieldAssignments) {
      await tx.update(documentFields).set({ recipientId: recipientByOrder.get(assignment.signingOrder)! }).where(and(eq(documentFields.id, assignment.fieldId), eq(documentFields.documentId, documentId)));
    }
    await tx.update(documents).set({ status: "pending", message, sentAt: now, signingMode }).where(eq(documents.id, documentId));
    await tx.insert(documentEvents).values({ documentId, actorName: workspaceActorName(ownerId), eventType: "sent", detail: message ? `Signature request created — message: ${message}` : "Signature request created" });
    return true;
  });
  if (!sent) return undefined;
  try { await createFlowdocsNotification(ownerId, { documentId, ...notificationForDocumentEvent({ eventType: "sent", detail: message ? `Signature request created — message: ${message}` : "Signature request created" }, documentId) }); } catch { console.warn("Document sent; notification projection deferred"); }
  return getDocumentDetail(ownerId, documentId);
}

export async function listTemplates(ownerId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(documentTemplates).where(eq(documentTemplates.ownerId, ownerId)).orderBy(desc(documentTemplates.updatedAt));
}

export async function saveTemplate(ownerId: number, input: { name: string; description?: string; sourceDocumentId?: number }) {
  const db = await getDb();
  if (!db) return undefined;
  let fieldBlueprint: unknown = [];
  if (input.sourceDocumentId) {
    const source = await getDocumentDetail(ownerId, input.sourceDocumentId);
    if (!source) return undefined;
    fieldBlueprint = source.fields.map(field => ({ draftSignerOrder: resolveFieldSigner(field,source.recipients), fieldType: field.fieldType, label: field.label, isRequired: field.isRequired, page: field.page, x: field.x, y: field.y, width: field.width, height: field.height }));
  }
  const result = await db.insert(documentTemplates).values({ ownerId, name: input.name, description: input.description, sourceDocumentId: input.sourceDocumentId, fieldBlueprint });
  return createdRow<typeof documentTemplates.$inferSelect>(documentTemplates, Number(result[0].insertId));
}

export async function createFromTemplate(ownerId: number, templateId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const template = (await db.select().from(documentTemplates).where(and(eq(documentTemplates.id, templateId), eq(documentTemplates.ownerId, ownerId))).limit(1))[0];
  if (!template) return undefined;
  const document = await createDocument({ ownerId, title: template.name, message: template.description ?? undefined, status: "draft" });
  if (!document) return undefined;
  const fieldBlueprint = Array.isArray(template.fieldBlueprint) ? template.fieldBlueprint : [];
  if (fieldBlueprint.length) {
    await db.insert(documentFields).values(fieldBlueprint.map((field: any) => ({ documentId: document.id, draftSignerOrder: Number.isInteger(field.draftSignerOrder)&&field.draftSignerOrder>=1&&field.draftSignerOrder<=10?field.draftSignerOrder:null, fieldType: field.fieldType, label: field.label, isRequired: Boolean(field.isRequired), page: Number(field.page), x: Number(field.x), y: Number(field.y), width: Number(field.width), height: Number(field.height) })));
  }
  return document;
}

export async function listContacts(ownerId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(contacts).where(eq(contacts.ownerId, ownerId)).orderBy(desc(contacts.createdAt));
}

export async function createContact(ownerId: number, input: { name: string; email: string; company?: string }) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.insert(contacts).values({ ownerId, ...input });
  return createdRow<typeof contacts.$inferSelect>(contacts, Number(result[0].insertId));
}

export async function listTeamMembers(ownerId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(teamMembers).where(eq(teamMembers.ownerId, ownerId)).orderBy(asc(teamMembers.createdAt));
}

export async function inviteTeamMember(ownerId: number, input: { name: string; email: string; role: "admin" | "member" }) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.insert(teamMembers).values({ ownerId, ...input, inviteStatus: "invited" });
  return createdRow<typeof teamMembers.$inferSelect>(teamMembers, Number(result[0].insertId));
}

export async function getSigningRequest(signingToken: string) {
  const db = await getDb();
  if (!db) return undefined;
  const recipient = (await db.select().from(documentRecipients).where(eq(documentRecipients.signingToken, signingToken)).limit(1))[0];
  if (!recipient) return undefined;
  const document = (await db.select().from(documents).where(eq(documents.id, recipient.documentId)).limit(1))[0];
  if (!document) return undefined;
  if(document.signingMode==="sequential"&&recipient.status!=="signed"){const route=await db.select().from(documentRecipients).where(eq(documentRecipients.documentId,document.id));if(!canSignInSequence(recipient,route,document.signingMode))return undefined;}
  const fields = await db.select().from(documentFields).where(and(eq(documentFields.documentId, document.id), eq(documentFields.recipientId, recipient.id)));
  return { document, recipient, fields };
}

/** Resolve access to stored files by their persisted document relationship. */
export async function canAccessStoredFile(key: string, ownerId?: number, signingToken?: string) {
  const db = await getDb();
  if (!db) return false;
  if (ownerId !== undefined) {
    const ownedDocument = await db.select({ id: documents.id }).from(documents).where(and(eq(documents.ownerId, ownerId), or(eq(documents.fileKey, key), eq(documents.completionKey, key)))).limit(1);
    if (ownedDocument.length) return true;
    const ownedSignature = await db.select({ id: documentRecipients.id }).from(documentRecipients).innerJoin(documents, eq(documents.id, documentRecipients.documentId)).where(and(eq(documents.ownerId, ownerId), eq(documentRecipients.signatureKey, key))).limit(1);
    if (ownedSignature.length) return true;
  }
  if (!signingToken) return false;
  const request = await getSigningRequest(signingToken);
  if (!request || !["pending", "completed"].includes(request.document.status)) return false;
  // Completed copies use the dedicated, server-enforced expiring download or verified mailbox routes.
  if(request.document.status==="completed")return false;
  return request.document.fileKey === key || request.recipient.signatureKey === key;
}

export async function setRecipientSignatureArtifact(signingToken: string, signature: { key: string; url: string }) {
  const db = await getDb();
  if (!db) return undefined;
  const request = await getSigningRequest(signingToken);
  if (!request) return undefined;
  if (request.document.status !== "pending" || request.recipient.status === "signed") throw new Error("This signing request is no longer active");
  await db.update(documentRecipients).set({ signatureKey: signature.key, signatureUrl: signature.url }).where(eq(documentRecipients.id, request.recipient.id));
  await db.insert(documentEvents).values({ documentId: request.document.id, recipientId: request.recipient.id, actorName: request.recipient.name, eventType: "signature_uploaded", detail: "Signature image uploaded" });
  await createFlowdocsNotification(request.document.ownerId, { documentId: request.document.id, ...notificationForDocumentEvent({ eventType: "signature_uploaded", detail: `${request.recipient.name} uploaded a signature image` }, request.document.id) });
  return getSigningRequest(signingToken);
}

export async function completeSigningRequest(signingToken: string, signatureValue: string, fieldValues: Array<{ id: number; value: string }>, useImage = false) {
  const db = await getDb();
  if (!db) throw new Error("Workspace unavailable");
  const first = await getSigningRequest(signingToken);
  if (!first) throw new Error("Signing request not found");
  const result = await db.transaction(async tx => {
    // Serialize completion for each document and recheck state after locking it.
    const document = (await tx.select().from(documents).where(eq(documents.id, first.document.id)).for("update"))[0];
    const recipient = (await tx.select().from(documentRecipients).where(eq(documentRecipients.signingToken, signingToken)).for("update"))[0];
    if (!document || !recipient || recipient.documentId !== document.id || document.status !== "pending" || recipient.status === "signed") throw new Error("This signing request is no longer active");
    if(document.signingMode==="sequential"){const route=await tx.select().from(documentRecipients).where(eq(documentRecipients.documentId,document.id));if(!canSignInSequence(recipient,route,document.signingMode))throw new Error("This recipient is not next in the signing order");}
    if (useImage && !recipient.signatureKey) throw new Error("Upload a signature image before completing");
    const assignedFields = await tx.select().from(documentFields).where(and(eq(documentFields.documentId, document.id), eq(documentFields.recipientId, recipient.id)));
    const values = new Map(fieldValues.map(field => [field.id, field.value.trim()]));
    const signedAt = new Date();
    for (const field of assignedFields) {
      if (field.fieldType === "date" && /^date signed$/i.test(field.label.trim())) {
        values.set(field.id, signedAt.toLocaleDateString("en-US", {timeZone:"UTC",month:"2-digit",day:"2-digit",year:"numeric"}));
      }
    }
    if(assignedFields.some(field=>field.fieldType==="text"&&field.label==="Checkbox"&&values.get(field.id)&&!["Yes","No"].includes(values.get(field.id)!)))throw new Error("Choose Yes or No for checkbox fields.");
    if (assignedFields.some(field => field.isRequired && field.fieldType !== "signature" && !values.get(field.id)) || (assignedFields.some(field => field.isRequired && field.fieldType === "signature") && !signatureValue.trim())) throw new Error("All required fields must be completed before signing");
    for (const field of assignedFields) {
      const value = field.fieldType === "signature" ? (useImage ? recipient.signatureUrl : signatureValue) : values.get(field.id);
      if (value) await tx.update(documentFields).set({ value }).where(eq(documentFields.id, field.id));
    }
    await tx.update(documentRecipients).set({ status: "signed", signedAt, ...(useImage ? {} : { signatureKey: null, signatureUrl: null }) }).where(eq(documentRecipients.id, recipient.id));
    await tx.insert(documentEvents).values({ documentId: document.id, recipientId: recipient.id, actorName: recipient.name, eventType: "signed", detail: "Document signed with electronic signature consent" });
    const outstanding = await tx.select().from(documentRecipients).where(eq(documentRecipients.documentId, document.id));
    const completed = outstanding.every(current => current.status === "signed");
    if (completed) {
      const allFields = await tx.select().from(documentFields).where(eq(documentFields.documentId, document.id));
      if (!document.fileKey) throw new Error("Original PDF not available");
      // Storage failure rolls back the final signature so the recipient can retry.
      const signed = await buildSignedPdf(await storageRead(document.fileKey), allFields.map(field => ({ ...field, signatureKey: outstanding.find(signer => signer.id === field.recipientId)?.signatureKey })), outstanding, document.title, storageRead);
      const completion = await storagePut(`${document.ownerId}/documents/${document.id}/completed-signed.pdf`, signed, "application/pdf");
      await tx.update(documents).set({ status: "completed", completedAt: signedAt, completionKey: completion.key, completionUrl: completion.url }).where(eq(documents.id, document.id));
      await tx.insert(documentEvents).values({ documentId: document.id, actorName: "FlowDocs", eventType: "completed", detail: "All recipients have completed signing" });
      await enqueueCompletionEmails(tx,document.id,document.ownerId,outstanding);
    }
    return { document, recipient, completed, outstanding };
  });
  try {
    await createFlowdocsNotification(result.document.ownerId, { documentId: result.document.id, ...notificationForDocumentEvent({ eventType: "signed", detail: `${result.recipient.name} completed their signature` }, result.document.id) });
    if (result.completed) await createFlowdocsNotification(result.document.ownerId, { documentId: result.document.id, ...notificationForDocumentEvent({ eventType: "completed", detail: "All recipients have completed signing" }, result.document.id) });
  } catch { console.warn("Signing saved; notification projection deferred"); }
  if(result.completed)void processCompletionEmails();
  if(!result.completed&&result.document.signingMode==="sequential"){
    try {
      const [prefs]=await db.select().from(workspacePreferences).where(eq(workspacePreferences.userId,result.document.ownerId)).limit(1);
      if(!prefs?.sendingPaused)await deliverSignatureRequests(result.document,result.outstanding);
    } catch { console.warn("Next signing request delivery deferred; sender can resend"); }
  }
  return getSigningRequest(signingToken);
}
