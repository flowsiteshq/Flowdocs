// Empty scoped concierge for unrelated browser regression harnesses. Actual
// persistence, credit reuse and voice handoffs are covered by concierge-browser.
export function emptyConciergeSession(scope, input = {}) {
  const suffix = String(scope).replace(/\D/g, "").slice(-12).padStart(12, "0");
  return {
    id: input.id || `10000000-0000-4000-8000-${suffix}`,
    workflowId: input.workflowId || `20000000-0000-4000-8000-${suffix}`,
    version: 1, mode: input.mode || input.legacy?.mode || "draft",
    messages: input.legacy?.messages || [], input: input.legacy?.input || "",
    title: input.legacy?.title || "", body: input.legacy?.body || "",
    signers: input.legacy?.signers || [], signingRequested: false,
    documentId: input.documentId || null, status: "collecting", completed: false,
    creditUsed: false, updatedAt: "2026-12-13T12:00:00.000Z", lastError: null,
  };
}
