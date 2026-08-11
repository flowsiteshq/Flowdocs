export function accessibleFieldLabel(label: string, isRequired: boolean): string {
  return isRequired ? `${label} (required)` : label;
}

export function signingErrorMessage(hasConsent: boolean, hasCompletedRequiredFields: boolean): string | null {
  if (!hasConsent) return "Please consent to use your electronic signature.";
  if (!hasCompletedRequiredFields) return "Please complete every required field before signing.";
  return null;
}
