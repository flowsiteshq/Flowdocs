export type IntakeStage = "name" | "purpose" | "recipient" | "ready";
export type ProcessingStage = Exclude<IntakeStage, "name">;

export const INTAKE_PROCESSING_DELAY_MS = 1150;

export const processingTransition = {
  name: { next: "purpose", message: "Noting your working title and shaping the document brief" },
  purpose: { next: "recipient", message: "Adding that context to your document brief" },
  recipient: { next: "ready", message: "Preparing a private signing route and your upload workspace" },
} as const satisfies Record<Exclude<IntakeStage, "ready">, { next: ProcessingStage; message: string }>;

export function nextProcessingStage(stage: Exclude<IntakeStage, "ready">) {
  return processingTransition[stage];
}
