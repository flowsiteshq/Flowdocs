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
