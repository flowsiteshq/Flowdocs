import type { ExpressCategory } from "../../../shared/expressDocuments";

export type ExpressDraft = {
  title: string;
  body: string;
  category: ExpressCategory;
  source: "ai" | "starter" | "import" | "blank";
  missingDetails: string[];
  signerRoles: string[];
  notice: string | null;
  elapsedMs: number;
  workflowId?: string;
};

export type ExpressSession = {
  prompt: string;
  category: "auto" | ExpressCategory;
  draft: ExpressDraft | null;
  savedId?: number;
  savedFingerprint?: string;
  pendingRequest?: { fingerprint: string; id: string } | null;
};

const key = (userId: number | string) => `flowdocs_express_${userId}`;
const categories = ["auto", "agreement", "letter", "proposal", "invoice", "policy", "minutes", "procedure", "consent", "custom"];

export function readExpressSession(storage: Pick<Storage, "getItem">, userId: number | string): ExpressSession | null {
  try {
    const raw = storage.getItem(key(userId));
    if (!raw || raw.length > 400000) return null;
    const value = JSON.parse(raw);
    if (typeof value?.prompt !== "string" || value.prompt.length > 12000 || !categories.includes(value.category)) return null;
    if (value.draft && (typeof value.draft.title !== "string" || value.draft.title.length > 255 || typeof value.draft.body !== "string" || value.draft.body.length > 60000 || !categories.slice(1).includes(value.draft.category) || !["ai", "starter", "import", "blank"].includes(value.draft.source) || (value.draft.notice !== null && typeof value.draft.notice !== "string") || !Number.isFinite(value.draft.elapsedMs) || value.draft.elapsedMs < 0 || !Array.isArray(value.draft.missingDetails) || !value.draft.missingDetails.every((x: unknown) => typeof x === "string") || !Array.isArray(value.draft.signerRoles) || !value.draft.signerRoles.every((x: unknown) => typeof x === "string"))) return null;
    return { prompt: value.prompt, category: value.category, draft: value.draft ?? null,
      savedId: Number.isSafeInteger(value.savedId) && value.savedId > 0 ? value.savedId : undefined,
      savedFingerprint: typeof value.savedFingerprint === "string" ? value.savedFingerprint : undefined,
      pendingRequest: typeof value.pendingRequest?.fingerprint === "string" && value.pendingRequest.fingerprint.length < 25000 && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.pendingRequest?.id) ? value.pendingRequest : null };
  } catch { return null; }
}

export function writeExpressSession(storage: Pick<Storage, "setItem">, userId: number | string, value: ExpressSession): boolean {
  try { storage.setItem(key(userId), JSON.stringify(value)); return true; } catch { return false; }
}

export function clearExpressSession(storage: Pick<Storage, "removeItem">, userId: number | string) {
  try { storage.removeItem(key(userId)); } catch { /* The draft still clears in memory. */ }
}

export function expressFingerprint(title: string, body: string) { return JSON.stringify([title.trim(), body.trim()]); }

export function transferExpressPrompt(userId: number | string | undefined, prompt: string) {
  if (!userId) return;
  try { sessionStorage.setItem("flowdocs_express_prompt", JSON.stringify({ userId, prompt })); } catch { /* The composer is still available. */ }
}

export function takeExpressPrompt(userId: number | string): string | null {
  try {
    const value = JSON.parse(sessionStorage.getItem("flowdocs_express_prompt") ?? "null");
    sessionStorage.removeItem("flowdocs_express_prompt");
    const entry = JSON.parse(sessionStorage.getItem("flowdocs_express_entry") ?? "null");
    sessionStorage.removeItem("flowdocs_express_entry");
    if (value?.userId === userId && typeof value.prompt === "string") return value.prompt.slice(0, 12000);
    return typeof entry?.prompt === "string" && Number.isFinite(entry.createdAt) && Date.now() - entry.createdAt >= 0 && Date.now() - entry.createdAt < 15 * 60000 ? entry.prompt.slice(0, 12000) : null;
  } catch { return null; }
}
