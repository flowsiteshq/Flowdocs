import type { IntakeStage } from "./intakeProcessing";

export type IntakeAnswerStep = Exclude<IntakeStage, "ready">;
export type IntakeAnswers = { title: string; purpose: string; recipient: string; email: string };
export const intakeSteps = ["name", "purpose", "recipient", "ready"] as const;

export function isAnswered(step: IntakeAnswerStep, stage: IntakeStage) {
  return intakeSteps.indexOf(step) < intakeSteps.indexOf(stage);
}
export function previousAnswer(stage: IntakeStage): IntakeAnswerStep | null {
  const index = intakeSteps.indexOf(stage);
  return index > 0 ? intakeSteps[index - 1] as IntakeAnswerStep : null;
}
export function validateIntakeAnswer(step: IntakeAnswerStep, answers: IntakeAnswers): string | null {
  if (step === "name") return !answers.title.trim() ? "Give your document a working title." : answers.title.trim().length > 255 ? "Keep the working title under 256 characters." : null;
  if (step === "purpose") return !answers.purpose.trim() ? "Add a short description of the purpose." : answers.purpose.trim().length > 4000 ? "Keep the purpose under 4,001 characters." : null;
  if (!answers.recipient.trim() || answers.recipient.trim().length > 255) return "Enter the recipient’s full name (up to 255 characters).";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answers.email.trim())) return "Enter a valid recipient email address.";
  return null;
}
export function applyIntakeEdit(answers: IntakeAnswers, step: IntakeAnswerStep, edited: IntakeAnswers): IntakeAnswers {
  if (step === "name") return {...answers, title: edited.title.trim()};
  if (step === "purpose") return {...answers, purpose: edited.purpose.trim()};
  return {...answers, recipient: edited.recipient.trim(), email: edited.email.trim()};
}
export function resumeIntakeStage(answers: IntakeAnswers, savedStage?: IntakeStage): IntakeStage {
  const incomplete = intakeSteps.slice(0, 3).find(step => validateIntakeAnswer(step as IntakeAnswerStep, answers)) ?? "ready";
  return savedStage && intakeSteps.indexOf(savedStage) >= 0 && intakeSteps.indexOf(savedStage) < intakeSteps.indexOf(incomplete) ? savedStage : incomplete;
}
