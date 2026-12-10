export type FlowdocsStatus = "draft" | "pending" | "completed" | "declined" | "void";

export type WorkflowRecipient = {
  id: string;
  signingOrder: number;
  status: "pending" | "viewed" | "signed" | "declined";
};

export function statusLabel(status: FlowdocsStatus): string {
  const labels: Record<FlowdocsStatus, string> = {
    draft: "Draft",
    pending: "Waiting",
    completed: "Completed",
    declined: "Declined",
    void: "Voided",
  };
  return labels[status];
}

export function signingQueue(recipients: WorkflowRecipient[], enforceOrder: boolean): WorkflowRecipient[] {
  if (!enforceOrder) return [...recipients];
  return [...recipients].sort((a, b) => a.signingOrder - b.signingOrder);
}

export function canCompleteSigning(requiredFieldValues: Array<string | null | undefined>, hasConsent: boolean): boolean {
  return hasConsent && requiredFieldValues.every(value => Boolean(value?.trim()));
}

export function sendReadiness(input: { hasSourcePdf: boolean; fieldCount: number; recipientCount: number; assignmentCount: number }): string | null {
  if (!input.hasSourcePdf) return "Attach a source PDF before sending this document.";
  if (input.fieldCount === 0) return "Add at least one required field before sending this document.";
  if (input.recipientCount === 0) return "Add at least one recipient before sending this document.";
  if (input.assignmentCount !== input.fieldCount) return "Assign every prepared field to a recipient before sending.";
  return null;
}

export function recipientRoutingError(recipients: Array<{ email: string; signingOrder: number }>): string | null {
  const normalizedEmails = recipients.map(recipient => recipient.email.trim().toLowerCase());
  const orders = recipients.map(recipient => recipient.signingOrder);
  if (new Set(normalizedEmails).size !== normalizedEmails.length) return "Each recipient must have a unique email address.";
  if (new Set(orders).size !== orders.length || orders.some(order => order < 1)) return "Each recipient must have a unique signing position.";
  return null;
}

export function fieldAssignmentError(fieldIds: number[], assignments: Array<{ fieldId: number; signingOrder: number }>, validSigningOrders: number[]): string | null {
  if (assignments.length !== fieldIds.length || new Set(assignments.map(assignment => assignment.fieldId)).size !== assignments.length) return "Assign every prepared field exactly once.";
  if (assignments.some(assignment => !fieldIds.includes(assignment.fieldId) || !validSigningOrders.includes(assignment.signingOrder))) return "Assign every prepared field to a configured recipient.";
  return null;
}

export function deliverableRecipients<T extends {status:string;signingOrder?:number}>(recipients:T[], mode?:string):T[] {
  const pending=recipients.filter(r=>r.status==="pending"||r.status==="viewed");
  if(mode!=="sequential")return pending;
  const next=[...recipients].filter(r=>r.status!=="signed").sort((a,b)=>(a.signingOrder??0)-(b.signingOrder??0))[0];
  return next&&pending.includes(next)?[next]:[];
}
export function canSignInSequence(recipient:{signingOrder:number;status:string}, recipients:Array<{signingOrder:number;status:string}>,mode?:string) {
  return mode!=="sequential"||recipient.status==="signed"||recipients.every(r=>r.signingOrder>=recipient.signingOrder||r.status==="signed");
}
