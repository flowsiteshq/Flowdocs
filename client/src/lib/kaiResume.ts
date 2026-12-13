export type KaiMode = "draft" | "review" | "help";
export type KaiMessage = {role: "user" | "assistant"; content: string};
export type KaiResume = {mode: KaiMode; messages: KaiMessage[]; input: string; workflowId?: string; completed?: boolean; pendingVoiceDraft?: boolean; pendingVoiceRevision?: boolean; signingRequested?: boolean; signingRecipients?: import("../../../shared/kaiSigning").KaiSigner[]; signingCollect?: boolean; jurisdictionState?: import("../../../shared/jurisdictionReview").StateCode; jurisdictionSkipped?: boolean; jurisdictionPending?: {action:"generate"|"revise";prompt:string}; stateReview?: import("../../../shared/jurisdictionReview").JurisdictionResearchResult | null; stateReviewUnavailable?: boolean; updatedAt: number};
const PREFIX = "flowdocs_kai_resume_v1:";
export function kaiResumeKey(userId: number | string, documentId?: number) {
  return PREFIX + userId + ":" + (documentId ?? "workspace");
}
export function kaiResumePath(documentId?: number) {
  return documentId ? "/kai?document=" + documentId : "/kai";
}
function parseResume(value: string | null): KaiResume | null {
  if (!value) return null;
  try {
    const x = JSON.parse(value);
    if (!["draft","review","help"].includes(x.mode) || typeof x.input !== "string" || !Array.isArray(x.messages) || !Number.isFinite(x.updatedAt)) return null;
    if (!x.messages.every((m: KaiMessage) => ["user","assistant"].includes(m.role) && typeof m.content === "string")) return null;
    if (!x.messages.length && !x.input.trim()) return null;
    return x;
  } catch { return null; }
}
export function readKaiResume(userId: number | string, documentId?: number, storage: Storage = sessionStorage) {
  try { return parseResume(storage.getItem(kaiResumeKey(userId, documentId))); } catch { return null; }
}
export function saveKaiResume(userId: number | string, documentId: number | undefined, state: Omit<KaiResume,"updatedAt">, storage: Storage = sessionStorage) {
  try {
    const key = kaiResumeKey(userId, documentId);
    if (!state.messages.length && !state.input.trim()) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify({...state, updatedAt: Date.now()}));
    return true;
  } catch { return false; }
}
export function latestKaiResume(userId: number | string, storage: Storage = sessionStorage): {documentId?: number; state: KaiResume} | null {
  try {
    let latest: {documentId?: number; state: KaiResume} | null = null;
    const prefix = PREFIX + userId + ":";
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const scope = key.slice(prefix.length);
      const documentId = scope === "workspace" ? undefined : Number(scope);
      if (documentId !== undefined && (!Number.isSafeInteger(documentId) || documentId <= 0)) continue;
      const state = parseResume(storage.getItem(key));
      if (state && (!latest || state.updatedAt > latest.state.updatedAt)) latest = {documentId,state};
    }
    return latest;
  } catch { return null; }
}
export function clearKaiResume(userId: number | string, documentId?: number, storage: Storage = sessionStorage) {
  try { storage.removeItem(kaiResumeKey(userId, documentId)); } catch {}
}
