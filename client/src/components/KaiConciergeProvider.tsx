import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { AudioLines, Check, ChevronDown, FileCheck2, Loader2, MessageCircle, Mic, Minus, Send, Sparkles, X } from "lucide-react";
import type { z } from "zod";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { latestKaiResume, readKaiResume } from "@/lib/kaiResume";
import { workspaceDraftScope } from "@/lib/workspaceSelection";
import { KaiVoicePanel } from "./KaiVoicePanel";
import { captureKaiSigner, kaiSigningPrompt, kaiSignersSchema } from "../../../shared/kaiSigning";
import { kaiLocalDate, mergeVoiceRequest, voiceAction, voiceSigningIntent, voiceRetryIntent } from "../../../shared/kaiVoice";
import { explicitReviewStates, skipJurisdictionAnswer, type StateCode } from "../../../shared/jurisdictionReview";
import type { ConciergeMode, ConciergeSession, conciergeOpenSchema, conciergeSaveSchema, conciergePrepareSchema } from "../../../shared/kaiConcierge";
import "./kai-concierge.css";

type ResumeInput = z.input<typeof conciergeOpenSchema>;
type SaveInput = Omit<z.input<typeof conciergeSaveSchema>, "id" | "expectedVersion">;
type PrepareInput = Omit<z.input<typeof conciergePrepareSchema>, "id" | "expectedVersion">;
type SubmitOptions = { voice?: boolean; action?: "discuss" | "generate" | "revise"; signingRequested?: boolean; jurisdictionState?: StateCode };
type PendingTurn = { id: string; turnId: string; prompt: string; action: "discuss" | "generate" | "revise"; options: SubmitOptions; request?: { voice?: boolean; signingRequested: boolean; jurisdictionState?: StateCode; localDate: string } };
type ConciergeContextValue = {
  session: ConciergeSession | null;
  recent: ConciergeSession[];
  input: string;
  setInput: (input: string) => void;
  loading: boolean;
  busy: boolean;
  error: string;
  opened: boolean;
  voiceOpen: boolean;
  open: (options?: { voice?: boolean }) => void;
  minimize: () => void;
  resume: (options?: ResumeInput) => Promise<ConciergeSession | null>;
  startNew: (mode?: ConciergeMode) => Promise<ConciergeSession | null>;
  submit: (text?: string, options?: SubmitOptions) => Promise<void>;
  retry: () => Promise<void>;
  save: (patch: SaveInput) => Promise<ConciergeSession | null>;
  prepare: (options?: PrepareInput) => Promise<ConciergeSession | null>;
  navigateToStudio: () => Promise<ConciergeSession | null>;
  reloadRecent: () => Promise<void>;
};
const ConciergeContext = createContext<ConciergeContextValue | null>(null);
export const useOptionalKaiConcierge = () => useContext(ConciergeContext);
export function useKaiConcierge() {
  const value = useOptionalKaiConcierge();
  if (!value) throw new Error("Kai concierge requires the authenticated workspace.");
  return value;
}

const messageFor = (error: unknown) => error instanceof Error ? error.message : "Kai could not complete that step. Your notes are preserved.";
const uuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const studioIntent = (text: string) => /\b(?:open|go|take me|switch|show|move|continue)\b/i.test(text) && /\b(?:studio|design cent(?:er|re)|document design|editor)\b/i.test(text) || /^(?:please )?(?:design|format|style|brand) (?:it|this|the document|the agreement|my document)(?: for me)?[.!?]*$/i.test(text.trim());
const questionOnly = (text: string) => /^(?:what|why|how|who|where|when|explain|tell me about|can you explain)\b/i.test(text.trim()) && !/\b(?:change|revise|update|add|remove|draft|create|write|prepare)\b/i.test(text);
const signingContinuation = (text: string) => /^(?:yes|okay|ok|go ahead|ready|done|continue|prepare sending|no more signers|that(?:'s| is) (?:all|everyone))[.!?]*$/i.test(text.trim());
const revisionIntent = (text: string) => /\b(?:revise|change|modify|correct|update|edit|cancel signing setup)\b/i.test(text);

function legacyInput(scope: string | number, options: ResumeInput): ResumeInput["legacy"] | undefined {
  let saved = options.documentId ? readKaiResume(scope, options.documentId) : latestKaiResume(scope)?.state;
  if (options.workflowId && saved?.workflowId !== options.workflowId) {
    saved = null;
    try {
      const prefix = "flowdocs_kai_resume_v1:" + scope + ":";
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (!key?.startsWith(prefix)) continue;
        const raw = JSON.parse(sessionStorage.getItem(key) || "null");
        if (raw?.workflowId === options.workflowId && Array.isArray(raw.messages)) { saved = raw; break; }
      }
    } catch { /* The server can still recover canonical workflow output. */ }
  }
  if (!saved || saved.mode === "help" && !saved.messages.length && !saved.input) return;
  return { mode: saved.mode, messages: saved.messages, input: saved.input, signers: saved.signingRecipients, signingRequested: saved.signingRequested, jurisdictionState: saved.jurisdictionState };
}

function legacyStudioInput(scope: string, options: ResumeInput = {}): ResumeInput | undefined {
  try {
    const prefix = "flowdocs_studio_kai_v1:" + scope + ":";
    const candidates: Array<{ started: number; input: ResumeInput }> = [];
    for (let index = 0; index < sessionStorage.length; index++) {
      const key = sessionStorage.key(index);
      if (!key?.startsWith(prefix)) continue;
      const suffix = key.slice(prefix.length);
      if (options.documentId && suffix !== String(options.documentId)) continue;
      const job = JSON.parse(sessionStorage.getItem(key) || "null");
      if (!job || !uuid(job.id) || options.workflowId && job.id !== options.workflowId || typeof job.prompt !== "string" || !Array.isArray(job.messages)) continue;
      const messages = job.messages.filter((row: unknown): row is { role: "user" | "assistant"; content: string } => !!row && typeof row === "object" && "role" in row && ["user", "assistant"].includes(String(row.role)) && "content" in row && typeof row.content === "string").map((row: { role: "user" | "assistant"; content: string }) => ({ role: row.role, content: row.content.slice(0, 16000) })).slice(-200);
      if (!messages.length && job.prompt.trim()) messages.push({ role: "user", content: job.prompt.slice(0, 12000) });
      const result = job.result;
      const title = typeof result?.title === "string" ? result.title.slice(0, 255) : undefined;
      const body = result?.kind === "document" && typeof result.reply === "string" ? result.reply.slice(0, 60000) : undefined;
      const documentId = /^[1-9]\d*$/.test(suffix) && Number.isSafeInteger(Number(suffix)) ? Number(suffix) : undefined;
      candidates.push({ started: Number(job.started) || 0, input: { workflowId: job.id, ...(documentId ? { documentId } : {}), legacy: { mode: "draft", messages, input: job.prompt.slice(0, 12000), title, body } } });
    }
    return candidates.sort((a, b) => b.started - a.started)[0]?.input;
  } catch { return; }
}

function readPending(scope: string, id: string) {
  try { const parsed = JSON.parse(sessionStorage.getItem("flowdocs_concierge_input_v1:" + scope + ":" + id) || "null"); return parsed?.dirty === true && typeof parsed.input === "string" ? parsed.input.slice(0, 12000) : null; } catch { return null; }
}
function writePending(scope: string, id: string, input: string, dirty = true) {
  try { sessionStorage.setItem("flowdocs_concierge_input_v1:" + scope + ":" + id, JSON.stringify({ input, dirty, savedAt: Date.now() })); } catch { /* Workspace persistence remains the primary save. */ }
}
function legacyFingerprint(options: ResumeInput) {
  let hash = 2166136261;
  const text = JSON.stringify(options.legacy);
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16) + ":" + text.length;
}
function readImport(scope: string, key: string): { fingerprint: string; id: string } | null {
  try { const value = JSON.parse(sessionStorage.getItem("flowdocs_concierge_import_v1:" + scope + ":" + key) || "null"); return value && typeof value.fingerprint === "string" && uuid(value.id) ? value : null; } catch { return null; }
}
function rememberImport(scope: string, key: string, options: ResumeInput, id: string) {
  try { sessionStorage.setItem("flowdocs_concierge_import_v1:" + scope + ":" + key, JSON.stringify({ fingerprint: legacyFingerprint(options), id })); } catch {}
}
function readActive(scope: string) {
  try { const value = sessionStorage.getItem("flowdocs_concierge_active_v1:" + scope); return uuid(value) ? value : null; } catch { return null; }
}
function pendingTurn(scope: string, id: string): PendingTurn | null {
  try {
    const value = JSON.parse(sessionStorage.getItem("flowdocs_concierge_turn_v1:" + scope + ":" + id) || "null");
    return value?.id === id && uuid(value.turnId) && typeof value.prompt === "string" && value.prompt.length <= 12000 && ["discuss", "generate", "revise"].includes(value.action) && typeof value.options === "object" ? value : null;
  } catch { return null; }
}
function storeTurn(scope: string, turn: PendingTurn | null, id: string) {
  try { const key = "flowdocs_concierge_turn_v1:" + scope + ":" + id; if (turn) sessionStorage.setItem(key, JSON.stringify(turn)); else sessionStorage.removeItem(key); } catch {}
}
const pdfRetry = (session: ConciergeSession | null) => !!session?.body && !!session.lastError && /PDF|design|export|font|character/i.test(session.lastError);

export function KaiConciergeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const scope = user ? String(workspaceDraftScope(user)) : "signed-out";
  // A different account/workspace must receive a fresh microphone and request scope.
  return user ? <ConciergeSessionProvider key={scope} scope={scope}>{children}</ConciergeSessionProvider> : <>{children}</>;
}

function ConciergeSessionProvider({ children, scope }: { children: ReactNode; scope: string }) {
  const utils = trpc.useUtils();
  const api = utils.client;
  const [location, navigate] = useLocation();
  const [session, setSession] = useState<ConciergeSession | null>(null);
  const [recent, setRecent] = useState<ConciergeSession[]>([]);
  const [input, updateInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [opened, setOpened] = useState(location === "/kai");
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceMounted, setVoiceMounted] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [spoken, setSpoken] = useState(true);
  const [voiceReply, setVoiceReply] = useState("");
  const [voiceReplyId, setVoiceReplyId] = useState(0);
  const [voiceContinue, setVoiceContinue] = useState(true);
  const [pauseSignal, setPauseSignal] = useState(0);
  const sessionRef = useRef<ConciergeSession | null>(null);
  const inputRef = useRef("");
  const booted = useRef(false);
  const mounted = useRef(true);
  const epoch = useRef(0);
  const queued = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);
  const interactivePending = useRef(0);
  const latestSubmit = useRef<() => Promise<void>>(async () => {});
  const lastTurn = useRef<PendingTurn | null>(null);
  const chatScroll = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const allowance = trpc.kai.available.useQuery(undefined, { retry: false });
  const remaining = allowance.data ? Math.max(0, allowance.data.limit - allowance.data.used) : null;

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; epoch.current++; }; }, []);
  const valid = (requestEpoch: number) => mounted.current && requestEpoch === epoch.current;
  const setInput = useCallback((text: string) => {
    const next = text.slice(0, 12000);
    inputRef.current = next;
    updateInput(next);
    if (sessionRef.current) writePending(scope, sessionRef.current.id, next);
  }, [scope]);
  const apply = (next: ConciergeSession, preserveInput = false) => {
    sessionRef.current = next;
    setSession(next);
    try { sessionStorage.setItem("flowdocs_concierge_active_v1:" + scope, next.id); } catch {}
    if (!preserveInput) { inputRef.current = next.input; updateInput(next.input); }
    writePending(scope, next.id, inputRef.current, inputRef.current !== next.input);
    setRecent(rows => [next, ...rows.filter(row => row.id !== next.id)].slice(0, 20));
  };
  const announce = (text: string, keepListening = true) => {
    setVoiceReply(text.replace(/[`#*_]/g, "").replace(/\s+/g, " ").slice(0, 1500));
    setVoiceContinue(keepListening);
    setVoiceReplyId(value => value + 1);
  };
  const enqueue = <T,>(operation: (requestEpoch: number) => Promise<T>, report = true, interactive = true): Promise<T | null> => {
    const requestEpoch = epoch.current;
    pending.current++;
    if (interactive) interactivePending.current++;
    if (mounted.current && interactive) setBusy(true);
    const job = queued.current.catch(() => {}).then(async () => {
      if (!valid(requestEpoch)) return null;
      try { return await operation(requestEpoch); }
      catch (failure) {
        if (valid(requestEpoch) && report) setError(messageFor(failure));
        if (valid(requestEpoch) && sessionRef.current) {
          try { const current = await api.kaiConcierge.open.mutate({ id: sessionRef.current.id }); if (valid(requestEpoch)) apply(current, true); } catch { /* Keep the local notes and original error. */ }
        }
        return null;
      } finally {
        pending.current--;
        if (interactive) interactivePending.current--;
        if (valid(requestEpoch)) { setBusy(interactivePending.current > 0); setLoading(false); }
      }
    });
    queued.current = job;
    return job;
  };

  const reloadRecent = async () => {
    const requestEpoch = epoch.current;
    try { const rows = await api.kaiConcierge.recent.query(); if (valid(requestEpoch)) setRecent(rows); } catch { /* The current session remains usable. */ }
  };
  const resume = (options: ResumeInput = {}) => {
    booted.current = true;
    return enqueue(async requestEpoch => {
      setError(""); setLoading(true);
      if (sessionRef.current && inputRef.current !== sessionRef.current.input) {
        const previous = sessionRef.current;
        const saved = await api.kaiConcierge.save.mutate({ id: previous.id, expectedVersion: previous.version, input: inputRef.current });
        if (!valid(requestEpoch)) return null;
        apply(saved, true);
      }
      let selected = { ...options };
      if (!selected.id && !selected.workflowId && !selected.documentId && !selected.new) {
        const rows = await api.kaiConcierge.recent.query();
        if (!valid(requestEpoch)) return null;
        setRecent(rows);
        const active = rows.find(row => row.id === readActive(scope)) ?? rows[0];
        if (active) selected = { id: active.id };
        const kai = latestKaiResume(scope);
        const studio = legacyStudioInput(scope);
        const candidates: Array<{ key: string; options: ResumeInput; updatedAt: number }> = [];
        if (studio?.legacy) {
          let updatedAt = 0;
          try {
            const raw = JSON.parse(sessionStorage.getItem("flowdocs_studio_kai_v1:" + scope + ":" + (studio.documentId ?? "new")) || "null");
            updatedAt = Number(raw?.started) || 0;
          } catch {}
          candidates.push({ key: "studio:" + studio.workflowId, options: studio, updatedAt });
        }
        if (kai?.state) candidates.push({ key: "kai:" + (kai.state.workflowId ?? kai.documentId ?? "workspace"), options: { ...(uuid(kai.state.workflowId) ? { workflowId: kai.state.workflowId } : {}), ...(kai.documentId ? { documentId: kai.documentId } : {}), legacy: legacyInput(scope, { documentId: kai.documentId, workflowId: kai.state.workflowId }) }, updatedAt: kai.state.updatedAt });
        for (const candidate of candidates) {
          if (!candidate.options.legacy) continue;
          const previous = readImport(scope, candidate.key);
          if (previous?.fingerprint === legacyFingerprint(candidate.options)) continue;
          const recovered = await api.kaiConcierge.open.mutate({ ...candidate.options, ...(previous ? { id: previous.id } : {}) });
          if (!valid(requestEpoch)) return null;
          rememberImport(scope, candidate.key, candidate.options, recovered.id);
          setRecent(current => [recovered, ...current.filter(row => row.id !== recovered.id)].slice(0, 20));
          // Preserve the original spoken conversation as the first continuation;
          // a separate failed Studio restart is recovered too, never mixed into it.
          if (!active || candidate.updatedAt > Date.parse(active.updatedAt)) selected = { id: recovered.id };
        }
      }
      if (!selected.id && !selected.new && !selected.legacy) selected.legacy = legacyInput(scope, selected);
      if (!selected.id && !selected.new && !selected.legacy) { const studio = legacyStudioInput(scope, selected); if (studio) selected = { ...studio, ...selected, legacy: studio.legacy }; }
      const next = await api.kaiConcierge.open.mutate(selected);
      if (!valid(requestEpoch)) return null;
      const pendingInput = readPending(scope, next.id);
      apply(next);
      if (pendingInput !== null && pendingInput !== next.input) setInput(pendingInput);
      lastTurn.current = pendingTurn(scope, next.id);
      setError(next.lastError ?? "");
      return next;
    });
  };
  useEffect(() => { if (!booted.current) void resume(); }, []);
  useEffect(() => { if (location === "/kai") setOpened(true); }, [location]);
  useEffect(() => { const chat = chatScroll.current;
    if (opened && chat) chat.scrollTo({ top: chat.scrollHeight, behavior: "smooth" }); }, [session?.messages.length, busy, opened]);

  const save = (patch: SaveInput) => enqueue(async requestEpoch => {
    const current = sessionRef.current;
    if (!current) throw new Error("Your Kai session is still opening. Your message is retained.");
    const result = await api.kaiConcierge.save.mutate({ id: current.id, expectedVersion: current.version, ...patch });
    if (!valid(requestEpoch)) return null;
    apply(result, patch.input === undefined || inputRef.current !== patch.input);
    setError("");
    return result;
  }, true, Object.keys(patch).some(key => key !== "input"));

  useEffect(() => {
    if (!session || input === session.input || loading || busy || error) return;
    const text = input;
    const timer = window.setTimeout(() => { if (inputRef.current === text && sessionRef.current?.id === session.id) void save({ input: text }); }, 800);
    return () => window.clearTimeout(timer);
  }, [input, session?.id, session?.version, loading, busy, error]);

  const prepareNow = async (options: PrepareInput, requestEpoch: number) => {
    const current = sessionRef.current;
    if (!current) throw new Error("Your saved conversation is still opening.");
    const result = await api.kaiConcierge.prepare.mutate({ id: current.id, expectedVersion: current.version, ...options });
    if (!valid(requestEpoch)) return null;
    apply(result.session, true);
    setError("");
    if (result.missing?.length) {
      announce(result.missing[0]);
      setOpened(true);
    } else {
      void utils.documents.list.invalidate();
      if (result.session.documentId) {
        const id = result.session.documentId;
        // A prior preview may have cached empty/stale recipients. Prime the
        // exact saved detail before SendPage initializes its editable form.
        await utils.documents.detail.cancel({ id });
        const detail = await api.documents.detail.query({ id });
        if (!valid(requestEpoch) || sessionRef.current?.id !== result.session.id || sessionRef.current.documentId !== id) return null;
        if (!detail || detail.document.id !== id) throw new Error("The prepared document is saved, but its review details could not be loaded. Retry preparation to open the current version.");
        utils.documents.detail.setData({ id }, detail);
        void utils.studio.detail.invalidate({ id });
      }
      if (result.navigate && /^\/(?:studio|prepare|send|documents)(?:[/?]|$)/.test(result.navigate)) {
        const destination = new URL(result.navigate, window.location.origin);
        if (options.prepare && destination.pathname.startsWith("/send/")) {
          destination.searchParams.set("kai", "1");
          destination.searchParams.set("kaiVersion", String(result.session.version));
        }
        navigate(destination.pathname + destination.search);
      }
      announce(options.prepare ? "Your document, recipients, and signature fields are prepared. I’m staying here with you. Review the PDF and exact recipient details before confirming Send request." : "Your saved document is open in Document Studio. I’m right here; tell me any changes you want.");
    }
    return result.session;
  };
  const prepare = (options: PrepareInput = {}) => enqueue(requestEpoch => prepareNow(options, requestEpoch));
  const navigateToStudio = () => prepare({ prepare: false });

  const submit = async (value?: string, options: SubmitOptions = {}) => {
    const text = (value ?? inputRef.current).trim();
    if (!text) return;
    setOpened(true);
    setInput(text);
    await enqueue(async requestEpoch => {
      let current = sessionRef.current;
      if (!current) throw new Error("Kai is opening your saved conversation. Your message is preserved; try again in a moment.");
      setError("");
      const replayingTurn = lastTurn.current?.id === current.id && lastTurn.current.prompt === text && lastTurn.current.action === options.action;
      if (pdfRetry(current) && /^(?:please )?(?:retry|try again|retry (?:the )?(?:pdf|design|export))[.!?]*$/i.test(text) && !lastTurn.current) {
        setInput("");
        await prepareNow({ prepare: false }, requestEpoch);
        return;
      }
      const writeDialogue = async (reply: string, patch: SaveInput = {}) => {
        const updated = await api.kaiConcierge.save.mutate({ id: current!.id, expectedVersion: current!.version, ...patch, input: "", messages: [...current!.messages, { role: "user", content: text }, { role: "assistant", content: reply }] });
        if (!valid(requestEpoch)) return null;
        apply(updated, inputRef.current !== text);
        current = updated;
        announce(reply);
        return updated;
      };
      if (!replayingTurn && current.body && studioIntent(text)) {
        const saved = await writeDialogue("I’ll open your saved document in Studio and stay with you while we finish it.");
        if (saved) await prepareNow({ prepare: false }, requestEpoch);
        return;
      }
      const signing = current.mode === "draft" && (options.signingRequested || voiceSigningIntent(text));
      let signerDiscussion = false;
      const addressCount = (text.match(/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig) || []).length;
      const signerDetails = addressCount > 0 || /\b(?:signers?|recipients?|email(?: address)?)\b/i.test(text) || /\bat\b.+\bdot\b/i.test(text) || current.signers.some(row => !row.name.trim()) && new RegExp("^[\\p{L}\\p{M}.'’ -]{2,90}$", "u").test(text.trim()) && !/\b(?:use|make|create|write|change|blue|red|logo|design|style|format|font|term|clause|contract|agreement|document)\b/i.test(text);
      if (!replayingTurn && current.completed && current.mode === "draft" && !revisionIntent(text) && (signing || current.signingRequested && !questionOnly(text) && (signerDetails || signingContinuation(text)))) {
        const rows = current.signers.length ? current.signers : [{ name: "", email: "" }];
        const commandOnly = /^(?:please )?(?:(?:prepare|make|get) (?:it|this|that|the|my)(?: (?:document|draft|agreement|contract))?(?: ready)? for sign(?:ing|atures?)|(?:open|show|continue to) (?:the )?(?:final )?review|(?:send|email|sign) (?:it|the document|this document))[.!?]*$/i.test(text.trim());
        const parsed = commandOnly ? null : captureKaiSigner(rows, text);
        const captured = parsed ?? rows;
        signerDiscussion = !commandOnly && (addressCount > 1 || signerDetails && !parsed);
        if (!signerDiscussion) {
        const complete = kaiSignersSchema.safeParse(captured).success;
        const reply = complete && (signing || signingContinuation(text)) ? "I’ll save the document and prepare each recipient’s signature fields. Nothing is being sent." : kaiSigningPrompt(captured);
        const saved = await writeDialogue(reply, { signers: captured, signingRequested: true });
        if (saved && complete && (signing || signingContinuation(text))) await prepareNow({ prepare: true, signers: captured }, requestEpoch);
        return;
        }
      }
      const classified = voiceAction(text, current.mode, current.completed, false);
      if (!replayingTurn && classified === "new-task") {
        const prior = await api.kaiConcierge.save.mutate({ id: current.id, expectedVersion: current.version, input: "" });
        if (!valid(requestEpoch)) return;
        apply(prior, true);
        const next = await api.kaiConcierge.open.mutate({ new: true, mode: current.mode });
        if (!valid(requestEpoch)) return;
        apply(next, true);
        current = next;
        lastTurn.current = null;
        navigate("/kai");
      }
      const action = options.action ?? (current.mode === "help" || questionOnly(text) ? "discuss" : current.completed ? "revise" : "generate");
      const state = options.jurisdictionState ?? (skipJurisdictionAnswer(text) ? undefined : explicitReviewStates(text, true).length === 1 ? explicitReviewStates(text, true)[0] : current.jurisdictionState);
      const previous = lastTurn.current;
      const sameTurn = previous && previous.id === current.id && previous.prompt === text && previous.action === action;
      const turnId = sameTurn ? previous.turnId : crypto.randomUUID();
      const request = sameTurn && previous.request ? previous.request : { voice: options.voice, signingRequested: current.signingRequested || signing, jurisdictionState: state, localDate: kaiLocalDate() };
      lastTurn.current = { id: current.id, turnId, prompt: text, action, options, request };
      storeTurn(scope, lastTurn.current, current.id);
      const result = await api.kaiConcierge.turn.mutate({ id: current.id, expectedVersion: current.version, turnId, prompt: text, action, ...request });
      if (!valid(requestEpoch)) return;
      apply(result.session, inputRef.current !== text);
      lastTurn.current = null;
      storeTurn(scope, null, result.session.id);
      setError(result.session.lastError ?? "");
      void utils.kai.available.invalidate();
      void utils.documents.list.invalidate();
      if (result.session.documentId) void utils.documents.detail.invalidate({ id: result.session.documentId });
      if (result.navigate && /^\/(?:studio|prepare|send|documents)(?:[/?]|$)/.test(result.navigate)) navigate(result.navigate);
      const concise = result.session.lastError || result.kind === "clarification" || result.kind === "answer" ? result.reply : result.session.mode === "review" ? "Your review is saved. Tell me anything you want to explore or clarify." : result.session.signingRequested ? "Your document is saved. I’ll prepare it for signatures. " + kaiSigningPrompt(result.session.signers.length ? result.session.signers : [{ name: "", email: "" }]) : result.session.completed ? "Your document is saved. I’m here for any changes, design choices, or signature preparation." : result.reply;
      announce(concise);
      if (!result.session.lastError && result.session.completed && result.session.mode === "draft" && result.session.signingRequested && kaiSignersSchema.safeParse(result.session.signers).success) await prepareNow({ prepare: true }, requestEpoch);
    });
    if (mounted.current && lastTurn.current) announce("I kept your notes. That step could not finish. Say retry when you’re ready, or add the missing details.", true);
  };
  latestSubmit.current = () => { const prior = lastTurn.current; return submit(prior?.prompt ?? inputRef.current, prior ? { ...prior.options, action: prior.action } : undefined); };
  const retry = async () => { if (pdfRetry(sessionRef.current) && !lastTurn.current && !inputRef.current.trim()) await prepare({ prepare: false }); else await latestSubmit.current(); };
  const open = (options?: { voice?: boolean }) => {
    setOpened(true);
    if (options?.voice) { setVoiceMounted(true); setVoiceOpen(true); }
    else window.setTimeout(() => composer.current?.focus({ preventScroll: true }), 0);
  };
  const startNew = async (mode: ConciergeMode = "draft") => {
    setPauseSignal(value => value + 1);
    setOpened(true);
    return resume({ new: true, mode });
  };
  const receiveVoice = (text: string, autoSubmit: boolean) => {
    if (autoSubmit && voiceRetryIntent(text) && (lastTurn.current || pdfRetry(sessionRef.current))) { void retry(); return; }
    const combined = mergeVoiceRequest(inputRef.current, text);
    if (!autoSubmit) { setInput(combined); return; }
    void submit(combined, { voice: true });
  };
  const context: ConciergeContextValue = { session, recent, input, setInput, loading, busy, error, opened, voiceOpen, open, minimize: () => setOpened(false), resume, startNew, submit, retry, save, prepare, navigateToStudio, reloadRecent };
  const status = loading ? "Opening saved conversation…" : busy ? "Kai is working…" : error ? "Notes retained · retry available" : input !== session?.input ? "Saving your notes…" : session ? "Saved to your workspace" : "Ready when you are";

  return <ConciergeContext.Provider value={context}>
    <div className={"fd-concierge-workspace " + (opened ? "fd-concierge-docked" : "")}>
      <div className="fd-concierge-page-content">{children}</div>
      <aside className={"fd-concierge-panel " + (opened ? "is-open" : "is-minimized")} aria-label="Kai document concierge" aria-hidden={!opened}>
        <header className="fd-concierge-head"><div className="fd-concierge-avatar"><Sparkles size={23}/><span /></div><div><span className="fd-concierge-eyebrow">YOUR DOCUMENT CONCIERGE</span><h2>Kai <small>Stays with you.</small></h2></div><button type="button" aria-label="Minimize Kai" title="Minimize Kai; an active voice conversation continues" onClick={() => setOpened(false)}><Minus size={20}/></button></header>
        <div className="fd-concierge-context"><div><FileCheck2 size={16}/><strong>{session?.title || (session?.mode === "review" ? "Contract review" : session?.mode === "help" ? "Ask Kai" : "Your next document")}</strong></div><span>{session?.creditUsed ? "Credit already covered" : "One document · one credit"}</span></div>
        <div ref={chatScroll} className="fd-concierge-scroll">
          <div className="fd-concierge-voice-toggle"><button type="button" aria-expanded={voiceOpen} onClick={() => { setVoiceMounted(true); setVoiceOpen(value => !value); }}><AudioLines size={18}/>{voiceActive ? "Conversation active" : "Talk to Kai"}<ChevronDown size={16}/></button>{voiceActive && <button type="button" aria-label="End Kai voice conversation" onClick={() => setPauseSignal(value => value + 1)}><X size={17}/></button>}</div>
          {voiceMounted && <div className={voiceOpen ? "" : "fd-concierge-voice-hidden"}><KaiVoicePanel disabled={loading || busy || allowance.data?.configured === false} onTranscript={receiveVoice} reply={voiceReply} replyId={voiceReplyId} continueAfterReply={voiceContinue} speakResponses={spoken} onSpeakResponses={setSpoken} onSessionChange={setVoiceActive} pauseSignal={pauseSignal}/></div>}
          {!session?.messages.length && !loading && <div className="fd-concierge-welcome"><MessageCircle size={25}/><h3>Tell me what’s happening.</h3><p>I’ll keep the details, ask what’s missing, create your document, and prepare its signature fields.</p><small>You can keep speaking as I move between pages.</small></div>}
          <div className="fd-concierge-messages" role="log" aria-label="Conversation with Kai" aria-live="polite">
            {(session?.messages ?? []).map((message, index) => <article key={index} className={message.role === "user" ? "fd-concierge-message is-user" : "fd-concierge-message"}><strong>{message.role === "user" ? "You" : "Kai"}</strong>{message.content.length > 1800 ? <details><summary>{message.role === "assistant" ? "Document draft and details" : "Your full notes"}</summary><p>{message.content}</p></details> : <p>{message.content}</p>}</article>)}
            {busy && <article className="fd-concierge-message fd-concierge-thinking"><Loader2 size={16}/><span>Keeping your document moving…</span></article>}
          </div>
          {session?.completed && <div className="fd-concierge-next"><button disabled={busy} onClick={() => void navigateToStudio()}><FileCheck2 size={16}/> Open saved document</button>{session.mode === "draft" && <button disabled={busy} onClick={() => void submit("Prepare this document for signatures.", { signingRequested: true })}>Prepare signatures</button>}</div>}
        </div>
        <form className="fd-concierge-composer" onSubmit={event => { event.preventDefault(); void submit(); }}>
          {error && <div className="fd-concierge-error" role="alert"><p>{error}</p><button type="button" disabled={busy || !!session && !input.trim() && !pdfRetry(session)} onClick={() => { if (!session) void resume(); else void retry(); }}>{session ? "Retry saved request" : "Retry opening Kai"}</button></div>}
          <label className="sr-only" htmlFor="kai-concierge-message">Message Kai</label>
          <textarea ref={composer} id="kai-concierge-message" aria-label="Message Kai" value={input} onChange={event => setInput(event.target.value)} maxLength={12000} rows={3} placeholder="Describe it, add a detail, or ask for a change…" onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!busy) void submit(); } }}/>
          <div className="fd-concierge-compose-actions"><button type="button" className="fd-concierge-mic" aria-label="Open Kai voice controls" onClick={() => open({ voice: true })}><Mic size={19}/></button><small>{session?.creditUsed ? "Revisions & preparation included" : remaining === null ? "Checking document credits…" : `${remaining} AI credits available`}</small><button type="submit" aria-label="Send to Kai" disabled={loading || busy || !input.trim()}><Send size={18}/></button></div>
          <div className="fd-concierge-save-status" role="status">{busy || loading ? <Loader2 size={12}/> : <Check size={12}/>}<span>{status}</span></div>
        </form>
      </aside>
      {!opened && <button className={"fd-concierge-launcher " + (voiceActive ? "is-listening" : "")} aria-label="Open Kai concierge" onClick={() => open()}>{voiceActive ? <AudioLines size={23}/> : <Sparkles size={22}/>}<span><strong>{voiceActive ? "Kai is with you" : "Continue with Kai"}</strong><small>{busy ? "Working on your document…" : voiceActive ? "Voice conversation continues" : session?.title || "One conversation, start to finish"}</small></span></button>}
    </div>
  </ConciergeContext.Provider>;
}
