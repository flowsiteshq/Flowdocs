import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  contacts,
  documents,
  documentEvents,
  documentFields,
  documentRecipients,
  documentTemplates,
  InsertDocument,
  InsertUser,
  notifications,
  teamMembers,
  users,
} from "../drizzle/schema";
import { ENV } from "./_core/env";
import { storagePut } from "./storage";
import { notificationForDocumentEvent } from "../shared/notificationProjection";
import { fieldAssignmentError, recipientRoutingError } from "../shared/flowdocs";

let _db: ReturnType<typeof drizzle> | null = null;

function pdfEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function completionPdf(lines: string[]): Buffer {
  const safeLines = lines.map(line => line.replace(/[\r\n]+/g, " ").slice(0, 120));
  const operations = safeLines.map((line, index) => `BT /F1 ${index === 0 ? 18 : 10} Tf 50 ${760 - index * 18} Td (${pdfEscape(line)}) Tj ET`).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(operations)} >>\nstream\n${operations}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach(offset => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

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
  updateSet.role = values.role;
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
  await db.insert(documentEvents).values({ documentId, actorName: "You", eventType: "created", detail: "Document created" });
  await createFlowdocsNotification(input.ownerId, { documentId, ...notificationForDocumentEvent({ eventType: "created", detail: "Document created" }, documentId) });
  return createdRow<typeof documents.$inferSelect>(documents, documentId);
}

export async function createGuidedDocument(input: InsertDocument & { intent?: string; firstRecipient?: { name: string; email: string } }) {
  const document = await createDocument(input);
  if (!document) return undefined;
  const db = await getDb();
  if (!db) return document;
  if (input.intent?.trim()) {
    await db.insert(documentEvents).values({ documentId: document.id, actorName: "You", eventType: "brief_captured", detail: `Document brief captured: ${input.intent.trim()}` });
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
  await db.insert(documentEvents).values({ documentId, actorName: "You", eventType: "resent", detail: "Signature request resent to outstanding recipients" });
  await createFlowdocsNotification(ownerId, { documentId, ...notificationForDocumentEvent({ eventType: "resent", detail: "Signature request resent to outstanding recipients" }, documentId) });
  return getDocumentDetail(ownerId, documentId);
}

export async function attachDocumentFile(ownerId: number, documentId: number, file: { fileKey: string; fileUrl: string }) {
  const db = await getDb();
  if (!db) return undefined;
  const existing = await getDocumentDetail(ownerId, documentId);
  if (!existing) return undefined;
  if (existing.document.status !== "draft") throw new Error("Only draft documents can be edited");
  await db.update(documents).set(file).where(eq(documents.id, documentId));
  await db.insert(documentEvents).values({ documentId, actorName: "You", eventType: "file_uploaded", detail: "Document PDF uploaded" });
  await createFlowdocsNotification(ownerId, { documentId, ...notificationForDocumentEvent({ eventType: "file_uploaded", detail: "Document PDF uploaded" }, documentId) });
  return getDocumentDetail(ownerId, documentId);
}

export async function saveDocumentFields(ownerId: number, documentId: number, fields: Array<{ fieldType: "signature" | "initials" | "date" | "text"; label: string; isRequired: boolean; page: number; x: number; y: number; width: number; height: number }>) {
  const db = await getDb();
  if (!db) return [];
  const existing = await getDocumentDetail(ownerId, documentId);
  if (!existing) return [];
  if (existing.document.status !== "draft") throw new Error("Only draft documents can be edited");
  await db.delete(documentFields).where(eq(documentFields.documentId, documentId));
  if (fields.length) await db.insert(documentFields).values(fields.map(field => ({ ...field, documentId })));
  await db.insert(documentEvents).values({ documentId, actorName: "You", eventType: "fields_updated", detail: `${fields.length} signing field${fields.length === 1 ? "" : "s"} prepared` });
  await createFlowdocsNotification(ownerId, { documentId, ...notificationForDocumentEvent({ eventType: "fields_updated", detail: `${fields.length} signing field${fields.length === 1 ? "" : "s"} prepared` }, documentId) });
  return db.select().from(documentFields).where(eq(documentFields.documentId, documentId));
}

export async function addRecipients(ownerId: number, documentId: number, recipients: Array<{ name: string; email: string; signingOrder: number }>) {
  const db = await getDb();
  if (!db) return [];
  const existing = await getDocumentDetail(ownerId, documentId);
  if (!existing) return [];
  if (existing.document.status !== "draft") throw new Error("Only draft documents can be edited");
  const routingError = recipientRoutingError(recipients);
  if (routingError) throw new Error(routingError);
  await db.delete(documentRecipients).where(eq(documentRecipients.documentId, documentId));
  if (recipients.length) await db.insert(documentRecipients).values(recipients.map(recipient => ({ ...recipient, documentId, signingToken: crypto.randomUUID().replace(/-/g, "") })));
  const savedRecipients = await db.select().from(documentRecipients).where(eq(documentRecipients.documentId, documentId)).orderBy(asc(documentRecipients.signingOrder));
  if (savedRecipients[0]) await db.update(documentFields).set({ recipientId: savedRecipients[0].id }).where(eq(documentFields.documentId, documentId));
  await db.insert(documentEvents).values({ documentId, actorName: "You", eventType: "recipients_updated", detail: `${recipients.length} recipient${recipients.length === 1 ? "" : "s"} configured` });
  await createFlowdocsNotification(ownerId, { documentId, ...notificationForDocumentEvent({ eventType: "recipients_updated", detail: `${recipients.length} recipient${recipients.length === 1 ? "" : "s"} configured` }, documentId) });
  return savedRecipients;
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

export async function sendDocument(ownerId: number, documentId: number, message: string | undefined, recipients: Array<{ name: string; email: string; signingOrder: number }>, fieldAssignments: Array<{ fieldId: number; signingOrder: number }>) {
  const db = await getDb();
  if (!db) return undefined;
  const existing = await getDocumentDetail(ownerId, documentId);
  if (!existing) return undefined;
  if (!existing.document.fileUrl) throw new Error("Attach a source PDF before sending this document");
  if (!existing.fields.length) throw new Error("Add at least one required field before sending this document");
  if (existing.document.status !== "draft") throw new Error("Only a draft document can be sent; use resend for an existing request");
  await addRecipients(ownerId, documentId, recipients);
  await assignDocumentFields(ownerId, documentId, fieldAssignments);
  const document = await getDocumentDetail(ownerId, documentId);
  if (!document) return undefined;
  await db.update(documents).set({ status: "pending", message, sentAt: new Date() }).where(eq(documents.id, documentId));
  await db.insert(documentEvents).values({ documentId, actorName: "You", eventType: "sent", detail: message ? `Signature request sent — message: ${message}` : "Signature request sent" });
  await createFlowdocsNotification(ownerId, { documentId, ...notificationForDocumentEvent({ eventType: "sent", detail: message ? `Signature request sent — message: ${message}` : "Signature request sent" }, documentId) });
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
    fieldBlueprint = source.fields.map(field => ({ fieldType: field.fieldType, label: field.label, isRequired: field.isRequired, page: field.page, x: field.x, y: field.y, width: field.width, height: field.height }));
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
    await db.insert(documentFields).values(fieldBlueprint.map((field: any) => ({ documentId: document.id, fieldType: field.fieldType, label: field.label, isRequired: Boolean(field.isRequired), page: Number(field.page), x: Number(field.x), y: Number(field.y), width: Number(field.width), height: Number(field.height) })));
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
  return request.document.fileKey === key || request.recipient.signatureKey === key || (request.recipient.status === "signed" && request.document.completionKey === key);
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

export async function completeSigningRequest(signingToken: string, signatureValue: string, fieldValues: Array<{ id: number; value: string }>) {
  const db = await getDb();
  if (!db) return undefined;
  const request = await getSigningRequest(signingToken);
  if (!request) return undefined;
  if (request.recipient.status === "signed") throw new Error("This signing request has already been completed");
  if (request.document.status !== "pending") throw new Error("This signing request is no longer active");
  const { document, recipient } = request;
  const assignedFields = await db.select().from(documentFields).where(and(eq(documentFields.documentId, document.id), eq(documentFields.recipientId, recipient.id)));
  const values = new Map(fieldValues.map(field => [field.id, field.value.trim()]));
  const missingField = assignedFields.find(field => field.isRequired && field.fieldType !== "signature" && !values.get(field.id));
  if (missingField || (assignedFields.some(field => field.isRequired && field.fieldType === "signature") && !signatureValue.trim())) {
    throw new Error("All required fields must be completed before signing");
  }
  for (const field of assignedFields) {
    const value = field.fieldType === "signature" ? (recipient.signatureUrl ?? signatureValue) : values.get(field.id);
    if (value) await db.update(documentFields).set({ value }).where(eq(documentFields.id, field.id));
  }
  await db.update(documentRecipients).set({ status: "signed", signedAt: new Date() }).where(eq(documentRecipients.id, recipient.id));
  await db.insert(documentEvents).values({ documentId: document.id, recipientId: recipient.id, actorName: recipient.name, eventType: "signed", detail: "Document signed" });
  await createFlowdocsNotification(document.ownerId, { documentId: document.id, ...notificationForDocumentEvent({ eventType: "signed", detail: `${recipient.name} completed their signature` }, document.id) });
  const outstanding = await db.select().from(documentRecipients).where(eq(documentRecipients.documentId, document.id));
  if (outstanding.every(current => current.status === "signed")) {
    const allFields = await db.select().from(documentFields).where(eq(documentFields.documentId, document.id));
    const evidence = [
      "Flowdocs completed document",
      `Document: ${document.title}`,
      `Completed: ${new Date().toISOString()}`,
      "Signers:",
      ...outstanding.map(current => `- ${current.name} (${current.email}) signed ${current.signedAt?.toISOString() ?? "now"}`),
      "Completed fields:",
      ...allFields.map(field => `- ${field.label}: ${field.value ?? "completed"}`),
      "This completion record is generated by Flowdocs and accompanies the source document.",
    ];
    const completion = await storagePut(`${document.ownerId}/documents/${document.id}/completed-signed-record.pdf`, completionPdf(evidence), "application/pdf");
    await db.update(documents).set({ status: "completed", completedAt: new Date(), completionKey: completion.key, completionUrl: completion.url }).where(eq(documents.id, document.id));
    await db.insert(documentEvents).values({ documentId: document.id, actorName: "Flowdocs", eventType: "completed", detail: "All recipients have completed signing" });
    await createFlowdocsNotification(document.ownerId, { documentId: document.id, ...notificationForDocumentEvent({ eventType: "completed", detail: "All recipients have completed signing" }, document.id) });
  }
  return getSigningRequest(signingToken);
}
