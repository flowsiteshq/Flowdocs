export type DocumentNotificationEvent = { eventType: string; detail: string };

export function notificationForDocumentEvent(event: DocumentNotificationEvent, documentId: number) {
  const category = ["sent", "resent", "signed", "completed", "recipients_updated", "signature_uploaded"].includes(event.eventType) ? "signing" as const : "document" as const;
  const titleByEvent: Record<string, string> = { created: "Document created", brief_captured: "Document brief captured", file_uploaded: "Source PDF uploaded", fields_updated: "Signing fields updated", recipients_updated: "Recipients updated", sent: "Signature request sent", resent: "Signature request resent", voided: "Document voided", signature_uploaded: "Signature uploaded", signed: "Signature completed", completed: "Document completed" };
  return { category, title: titleByEvent[event.eventType] ?? "Document activity", detail: event.detail, destination: `/documents/${documentId}` };
}
