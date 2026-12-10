export type StudioEditorFields = { title: string; body: string };

export function studioTemplateFields(template: { id: string; title: string; body: string }): StudioEditorFields {
  return { title: template.id === "blank" ? "" : template.title, body: template.body };
}

function sameFields(a: StudioEditorFields, b: StudioEditorFields) {
  return a.title === b.title && a.body === b.body;
}

/** Untouched starters and saved drafts can be replaced without a warning.
 * Protect edits, including title-only edits, imports and generated drafts.
 */
export function templateReplacementNeedsConfirmation(
  current: StudioEditorFields,
  baseline: StudioEditorFields,
  next: StudioEditorFields,
): boolean {
  return !sameFields(current, next) && !sameFields(current, baseline);
}
