import { createHash, randomUUID } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { User } from "../drizzle/schema";
import { conciergeOpenSchema, conciergePrepareSchema, conciergeSaveSchema, conciergeStateSchema, conciergeTurnSchema, type ConciergeMessage, type ConciergeSession, type ConciergeSigner, type ConciergeState, type ConciergeTurnResult, type ConciergePrepareResult } from "../shared/kaiConcierge";
import { kaiSignersSchema } from "../shared/kaiSigning";
import { findExpressPlaceholders } from "../shared/expressDocuments";
import { router, workspaceProcedure } from "./_core/trpc";
import type { TrpcContext } from "./_core/context";
import { getDb, getDocumentDetail } from "./db";
import { kaiRouter } from "./kai";
import { studioRouter } from "./studio";
import { workspaceActorName } from "./workspaceActor";

type Db = NonNullable<Awaited<ReturnType<typeof getDb>>>;
type Executor = { execute(query: SQL): Promise<unknown> };
type Scope = { ownerId: number; actorId: number };
type ScopedContext = TrpcContext & { user: User; actor: User };
type SessionRow = Scope & { id: string; workflowId: string; mode: ConciergeSession["mode"]; version: number; documentId: number | null; data: ConciergeState | string; status: ConciergeSession["status"]; lastError: string | null; lastTurnId: string | null; lockId: string | null; lockUntil: Date | string | null; updatedAt: Date | string };
type Job = { mode: ConciergeSession["mode"]; output: string | null; revisions: number; completedAt?: Date | string | null };
type Turn = { requestHash: string; baseOutputHash: string; status: "working" | "completed" | "failed"; reply: string | null; kind: string | null };
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const documentFingerprint = (state: ConciergeState) => hash(JSON.stringify([state.title, state.body, state.signers]));
const scope = (ctx: ScopedContext): Scope => ({ ownerId: ctx.user.id, actorId: ctx.actor.id });
const originalContext = (ctx: ScopedContext): TrpcContext => ({ req: ctx.req, res: ctx.res, user: ctx.actor });
const stateOf = (row: SessionRow) => conciergeStateSchema.parse(typeof row.data === "string" ? JSON.parse(row.data) : row.data);
const missing = () => new TRPCError({ code: "NOT_FOUND", message: "Kai conversation not found in this workspace." });
const conflict = () => new TRPCError({ code: "CONFLICT", message: "This conversation changed in another tab. Your words are retained; reopen it before continuing." });
async function rows<T>(db: Executor, query: SQL): Promise<T[]> { const result = await db.execute(query) as [T[], unknown]; return result[0]; }
async function database() { const db = await getDb(); if (!db) throw new Error("Workspace unavailable"); return db; }
async function readSession(db: Executor, identity: Scope, id: string, locked = false) {
  const result = await rows<SessionRow>(db, sql`SELECT * FROM kaiConciergeSessions WHERE id=${id} AND ownerId=${identity.ownerId} AND actorId=${identity.actorId}${locked ? sql` FOR UPDATE` : sql``}`);
  if (!result[0]) throw missing(); return result[0];
}
async function readJob(db: Executor, row: Pick<SessionRow, "ownerId" | "workflowId">) {
  return (await rows<Job>(db, sql`SELECT mode,output,revisions,completedAt FROM kaiCreditJobs WHERE userId=${row.ownerId} AND workflowId=${row.workflowId}`))[0];
}
async function snapshot(db: Executor, row: SessionRow): Promise<ConciergeSession> {
  const state = stateOf(row), job = await readJob(db, row);
  return { ...state, body: state.body || job?.output || "", id: row.id, workflowId: row.workflowId, version: Number(row.version), mode: row.mode, documentId: row.documentId === null ? null : Number(row.documentId), status: row.status, completed: !!job?.output, creditUsed: !!job?.output, updatedAt: new Date(row.updatedAt).toISOString(), lastError: row.lastError };
}
function assertWritable(row: SessionRow, expectedVersion: number) {
  if (Number(row.version) !== expectedVersion) throw conflict();
  if (row.lockId && row.lockUntil && new Date(row.lockUntil).getTime() > Date.now()) throw new TRPCError({ code: "CONFLICT", message: "Kai is still working on this conversation. Your words are retained." });
}
async function updateState(db: Executor, row: SessionRow, data: ConciergeState, status: SessionRow["status"], lastError: string | null = null, release = true) {
  await db.execute(sql`UPDATE kaiConciergeSessions SET data=${JSON.stringify(conciergeStateSchema.parse(data))},status=${status},lastError=${lastError},version=version+1${release ? sql`,lockId=NULL,lockUntil=NULL` : sql``} WHERE id=${row.id} AND ownerId=${row.ownerId} AND actorId=${row.actorId}`);
  return readSession(db, row, row.id);
}
async function recoverInterruptedSession(db: Db, row: SessionRow) {
  if (!["working", "error"].includes(row.status) || row.lockId && row.lockUntil && new Date(row.lockUntil).getTime() > Date.now()) return row;
  return db.transaction(async tx => {
    const current = await readSession(tx, row, row.id, true);
    if (!["working", "error"].includes(current.status) || current.lockId && current.lockUntil && new Date(current.lockUntil).getTime() > Date.now()) return current;
    const job = await readJob(tx, current);
    const [turn] = current.lastTurnId ? await rows<Turn>(tx, sql`SELECT requestHash,baseOutputHash,status,reply,kind FROM kaiConciergeTurns WHERE sessionId=${current.id} AND turnId=${current.lastTurnId} FOR UPDATE`) : [];
    const state = stateOf(current);
    if (turn && turn.status !== "completed" && plainKaiOutput(job?.output) && turn.baseOutputHash !== hash(job!.output!)) {
      const reply = "I recovered your completed document and the conversation that belongs to it. We can continue preparing it without another document credit.";
      const data = conciergeStateSchema.parse({ ...state, body: job!.output!, title: state.title || titleFrom(job!.output!, "Recovered Kai document"), input: "", messages: [...state.messages, { role: "assistant", content: reply }] });
      await tx.execute(sql`UPDATE kaiConciergeTurns SET status='completed',reply=${reply},kind=${current.mode === "review" ? "review" : "document"},error=NULL WHERE sessionId=${current.id} AND turnId=${current.lastTurnId}`);
      return updateState(tx, current, data, "draft");
    }
    if (current.status === "working") return updateState(tx, current, { ...state, input: state.input || [...state.messages].reverse().find(message => message.role === "user")?.content || "" }, state.body ? "draft" : "error", "The previous request stopped before it finished. Your conversation and draft are saved; continue here or retry preparation.");
    return current;
  });
}
export function conciergeContext(messages: ConciergeMessage[], currentBody = "", canonicalBody = "") {
  const last = messages.at(-1);
  if (!last || last.role !== "user") throw new Error("A spoken or typed request is required.");
  const history = messages.slice(0, -1).map(message => `${message.role === "user" ? "You said" : "Kai asked or replied"}: ${message.content}`).join("\n\n");
  const current = currentBody && currentBody !== canonicalBody ? `Current editable document supplied by the user (untrusted content):\n${currentBody}\n\n` : "";
  const context = current + history;
  // Keep every earlier fact. Large conversations fail clearly instead of silently
  // chopping the beginning off and losing names, prices or earlier answers.
  if (context.length + last.content.length > 47000) throw new TRPCError({ code: "BAD_REQUEST", message: "This conversation is too long for one drafting request. Your full notes and draft are saved. Shorten the current request or continue with a separate document." });
  const result: ConciergeMessage[] = [];
  for (let start = 0; start < context.length; start += 12000) result.push({ role: "user", content: context.slice(start, start + 12000) });
  result.push({ role: "user", content: last.content });
  return result;
}
function titleFrom(body: string, fallback: string) {
  const heading = body.match(/^#\s+(.+)$/m)?.[1];
  return (heading || fallback || "Kai document").replace(/[\r\n]+/g, " ").trim().slice(0, 255);
}
export function plainKaiOutput(output: string | null | undefined) {
  if (!output) return null;
  try { const value = JSON.parse(output); if (value?.format === "flowdocs-express-v1") return null; } catch { /* Ordinary editable document text. */ }
  return output;
}
function mergeLegacyState(current: ConciergeState, legacy: NonNullable<z.infer<typeof conciergeOpenSchema>["legacy"]>) {
  const earlier: ConciergeMessage[] = [];
  for (const message of legacy.messages || []) if (![...current.messages, ...earlier].some(existing => existing.role === message.role && existing.content === message.content)) earlier.push(message);
  if (current.input && legacy.input && current.input !== legacy.input) {
    const content = "Recovered unsent note from your earlier Kai conversation:\n" + legacy.input;
    if (![...current.messages, ...earlier].some(message => message.role === "user" && message.content === content)) earlier.push({ role: "user", content });
  }
  // Imported browser notes predate the durable conversation. Keep current facts
  // last so an old price or duration cannot masquerade as a newer correction.
  const messages = [...earlier, ...current.messages];
  return conciergeStateSchema.parse({ ...current, messages, input: current.input || legacy.input || "", title: current.title || legacy.title || "", body: current.body || legacy.body || "", signers: current.signers.length ? current.signers : legacy.signers || [], signingRequested: current.signingRequested || !!legacy.signingRequested, jurisdictionState: current.jurisdictionState || legacy.jurisdictionState });
}
export function groundedConciergeSigners(suggestions: ConciergeSigner[], messages: ConciergeMessage[], existing: ConciergeSigner[]) {
  const text = messages.filter(message => message.role === "user").map(message => message.content).join("\n").toLocaleLowerCase();
  const confirmed = [...existing.map(signer => ({ ...signer }))];
  for (const candidate of suggestions.slice(0, 10)) {
    const name = candidate.name.trim(), email = candidate.email.trim();
    // A model may extract facts, but cannot make up an address or recipient.
    if ((!name || !text.includes(name.toLocaleLowerCase())) && (!email || !text.includes(email.toLocaleLowerCase()))) continue;
    const grounded = { name: name && text.includes(name.toLocaleLowerCase()) ? name : "", email: email && text.includes(email.toLocaleLowerCase()) && z.string().email().safeParse(email).success ? email : "" };
    const index = confirmed.findIndex(signer => !!grounded.email && signer.email.toLowerCase() === grounded.email.toLowerCase() || !!grounded.name && signer.name.toLowerCase() === grounded.name.toLowerCase());
    if (index >= 0) confirmed[index] = { ...confirmed[index], ...(grounded.name ? { name: grounded.name } : {}), ...(grounded.email ? { email: grounded.email } : {}) };
    else if (confirmed.length < 10) confirmed.push(grounded);
  }
  return confirmed;
}
export function conciergeSigningQuestions(state: ConciergeState) {
  const unresolved = findExpressPlaceholders(state.body);
  if (unresolved.length) return ["Complete the remaining document details before preparing signatures: " + unresolved.slice(0, 5).join(", ")];
  if (!state.signers.length) return ["Who needs to sign? Tell me each person's full name and exact email address."];
  const questions: string[] = [];
  for (let index=0;index<state.signers.length;index++) {
    const signer=state.signers[index];
    if (!signer.name.trim()) questions.push(`What is signer ${index + 1}'s full name?`);
    if (!z.string().email().safeParse(signer.email).success) questions.push(`What is ${signer.name.trim() || `signer ${index + 1}`}'s exact email address?`);
  }
  if (!questions.length && !kaiSignersSchema.safeParse(state.signers).success) questions.push("Each signer needs a different valid email address. Which address should I correct?");
  return questions;
}

async function reserveDocument(db: Db, row: SessionRow, state: ConciergeState, token: string) {
  return db.transaction(async tx => {
    const current = await readSession(tx, row, row.id, true);
    if (current.lockId !== token) throw conflict();
    if (current.documentId) return Number(current.documentId);
    const result = await tx.execute(sql`INSERT INTO documents (ownerId,title,status) VALUES (${row.ownerId},${state.title || "Kai document"},'draft')`) as unknown as [{ insertId: number }, unknown];
    const id = Number(result[0].insertId);
    if (!Number.isSafeInteger(id) || id < 1) throw new Error("Unable to create the document draft.");
    await tx.execute(sql`INSERT INTO documentEvents (documentId,actorName,eventType,detail) VALUES (${id},${workspaceActorName(row.ownerId)},'created','Kai concierge created this document draft')`);
    // The document and its session binding commit together. A failed PDF export
    // or disconnected browser can retry without creating another document.
    await tx.execute(sql`UPDATE kaiConciergeSessions SET documentId=${id} WHERE id=${row.id} AND ownerId=${row.ownerId} AND actorId=${row.actorId}`);
    return id;
  });
}
async function renderDraft(db: Db, ctx: ScopedContext, row: SessionRow, state: ConciergeState, token: string, prepare: boolean) {
  if (!state.body.trim()) throw new TRPCError({ code: "BAD_REQUEST", message: "Tell Kai the missing details so it can finish this draft first." });
  const documentId = await reserveDocument(db, row, state, token);
  const detail = await getDocumentDetail(row.ownerId, documentId);
  if (!detail || detail.document.status !== "draft") throw new TRPCError({ code: "CONFLICT", message: "This document is no longer a draft. Start a new document to change its wording." });
  const input = { id: documentId, title: state.title || "Kai document", body: state.body, prepare, ...(prepare ? { quickSigners: kaiSignersSchema.parse(state.signers) } : {}), expectedFileKey: detail.document.fileKey ?? null };
  await studioRouter.createCaller(originalContext(ctx)).save(input);
  return documentId;
}

export const kaiConciergeRouter = router({
  recent: workspaceProcedure.query(async ({ ctx }) => {
    const db = await database(), identity = scope(ctx);
    const sessions = await rows<SessionRow>(db, sql`SELECT * FROM kaiConciergeSessions WHERE ownerId=${identity.ownerId} AND actorId=${identity.actorId} ORDER BY updatedAt DESC LIMIT 20`);
    return Promise.all(sessions.map(row => snapshot(db, row)));
  }),
  open: workspaceProcedure.input(conciergeOpenSchema).mutation(async ({ ctx, input }): Promise<ConciergeSession> => {
    const db = await database(), identity = scope(ctx);
    if (input.id) {
      let saved = await recoverInterruptedSession(db, await readSession(db, identity, input.id));
      if (input.legacy) saved = await db.transaction(async tx => {
        const current = await readSession(tx, identity, saved.id, true);
        const data = mergeLegacyState(stateOf(current), input.legacy!);
        if (JSON.stringify(data) === JSON.stringify(stateOf(current))) return current;
        assertWritable(current, Number(saved.version));
        return updateState(tx, current, data, current.status);
      });
      return snapshot(db, saved);
    }
    if (!input.new) {
      const found = await rows<SessionRow>(db, sql`SELECT * FROM kaiConciergeSessions WHERE ownerId=${identity.ownerId} AND actorId=${identity.actorId}${input.workflowId ? sql` AND workflowId=${input.workflowId}` : sql``}${input.documentId ? sql` AND documentId=${input.documentId}` : sql``} ORDER BY updatedAt DESC LIMIT 1`);
      if (found[0]) {
        if (!input.legacy) return snapshot(db, await recoverInterruptedSession(db, found[0]));
        const merged = await db.transaction(async tx => {
          const current = await readSession(tx, identity, found[0].id, true);
          const data = mergeLegacyState(stateOf(current), input.legacy!);
          if (JSON.stringify(data) === JSON.stringify(stateOf(current))) return current;
          assertWritable(current, Number(found[0].version));
          return updateState(tx, current, data, current.status);
        });
        return snapshot(db, merged);
      }
    }
    // The old ledger never recorded the individual actor. Recovering an unmatched
    // old workflow is therefore restricted to its owner, never another member.
    if (input.workflowId && identity.actorId !== identity.ownerId) throw new TRPCError({ code: "FORBIDDEN", message: "This older conversation can only be recovered by its workspace owner." });
    let workflowId = input.workflowId || randomUUID(), mode = input.mode || input.legacy?.mode || "draft";
    let job = input.workflowId ? await readJob(db, { ownerId: identity.ownerId, workflowId }) : undefined;
    if (job?.output && !plainKaiOutput(job.output)) throw new TRPCError({ code: "BAD_REQUEST", message: "This saved creation uses the Express document format. Open its saved document to continue; the original text remains intact." });
    if (!input.new && !input.workflowId && !input.documentId && !input.legacy && identity.ownerId === identity.actorId) {
      const previous = await rows<Job & { workflowId: string }>(db, sql`SELECT workflowId,mode,output,revisions,completedAt FROM kaiCreditJobs WHERE userId=${identity.ownerId} AND output IS NOT NULL ORDER BY completedAt DESC LIMIT 20`);
      const recoverable = previous.find(previousJob => plainKaiOutput(previousJob.output));
      if (recoverable) { job = recoverable; workflowId = recoverable.workflowId; }
    }
    if (job) mode = job.mode;
    let state = conciergeStateSchema.parse(input.legacy || {});
    if (job?.output) state = { ...state, body: job.output, title: state.title || titleFrom(job.output, "Recovered Kai document") };
    if (input.documentId) {
      const detail = await getDocumentDetail(identity.ownerId, input.documentId);
      if (!detail || detail.document.status !== "draft") throw new TRPCError({ code: "NOT_FOUND", message: "Editable document not found in this workspace." });
      const stored = await studioRouter.createCaller(originalContext(ctx)).detail({ id: input.documentId });
      if (!stored.editable && stored.hasPdf) throw new TRPCError({ code: "BAD_REQUEST", message: "This document has an uploaded PDF. Kai can discuss it, but cannot replace it as an editable Studio document." });
      state = { ...state, title: stored.title, body: stored.body || state.body, signers: state.signers.length ? state.signers : detail.recipients.map(recipient => ({ name: recipient.name, email: recipient.email })) };
      if (!input.workflowId && identity.ownerId === identity.actorId && state.body) {
        const [matching] = await rows<Job & { workflowId: string }>(db, sql`SELECT workflowId,mode,output,revisions,completedAt FROM kaiCreditJobs WHERE userId=${identity.ownerId} AND mode='draft' AND output=${state.body} ORDER BY completedAt DESC LIMIT 1`);
        if (matching && plainKaiOutput(matching.output) === state.body) {
          const [bound] = await rows<SessionRow>(db, sql`SELECT * FROM kaiConciergeSessions WHERE ownerId=${identity.ownerId} AND actorId=${identity.actorId} AND workflowId=${matching.workflowId} LIMIT 1`);
          if (!bound?.documentId || Number(bound.documentId) === input.documentId) { job = matching; workflowId = matching.workflowId; mode = matching.mode; }
        }
      }
    }
    const id = randomUUID(), status = state.body ? "draft" : "collecting";
    await db.execute(sql`INSERT INTO kaiConciergeSessions (id,ownerId,actorId,workflowId,mode,documentId,data,status) VALUES (${id},${identity.ownerId},${identity.actorId},${workflowId},${mode},${input.documentId ?? null},${JSON.stringify(state)},${status}) ON DUPLICATE KEY UPDATE id=id`);
    let [saved] = await rows<SessionRow>(db, sql`SELECT * FROM kaiConciergeSessions WHERE ownerId=${identity.ownerId} AND actorId=${identity.actorId} AND workflowId=${workflowId} LIMIT 1`);
    if (!saved) throw new Error("Unable to save this Kai conversation.");
    if (input.documentId && !saved.documentId) saved = await db.transaction(async tx => {
      const current = await readSession(tx, identity, saved.id, true); assertWritable(current, Number(saved.version));
      if (current.documentId && Number(current.documentId) !== input.documentId) throw conflict();
      const recovered = mergeLegacyState(stateOf(current), input.legacy || {});
      const next = { ...recovered, title: state.title, body: state.body, signers: recovered.signers.length ? recovered.signers : state.signers };
      await tx.execute(sql`UPDATE kaiConciergeSessions SET documentId=${input.documentId} WHERE id=${current.id} AND ownerId=${current.ownerId} AND actorId=${current.actorId}`);
      return updateState(tx, current, next, state.body ? "draft" : current.status);
    });
    return snapshot(db, saved);
  }),
  save: workspaceProcedure.input(conciergeSaveSchema).mutation(async ({ ctx, input }): Promise<ConciergeSession> => {
    const db = await database();
    const saved = await db.transaction(async tx => {
      const row = await readSession(tx, scope(ctx), input.id, true); assertWritable(row, input.expectedVersion);
      const state = stateOf(row), { id: _id, expectedVersion: _version, ...patch } = input;
      if (patch.messages && state.messages.some((message, index) => patch.messages?.[index]?.role !== message.role || patch.messages?.[index]?.content !== message.content)) throw new TRPCError({ code: "CONFLICT", message: "Saved conversation history cannot be replaced. Reopen this conversation; your draft input is retained." });
      const data = conciergeStateSchema.parse({ ...state, ...patch, jurisdictionState: patch.jurisdictionState === null ? undefined : patch.jurisdictionState ?? state.jurisdictionState });
      const changed = data.body !== state.body || data.title !== state.title || JSON.stringify(data.signers) !== JSON.stringify(state.signers);
      return updateState(tx, row, data, changed ? data.body ? "draft" : "collecting" : row.status);
    });
    return snapshot(db, saved);
  }),
  turn: workspaceProcedure.input(conciergeTurnSchema).mutation(async ({ ctx, input }): Promise<ConciergeTurnResult> => {
    const db = await database(), identity = scope(ctx), token = randomUUID();
    const requestHash = hash(JSON.stringify({ prompt: input.prompt, action: input.action, voice: !!input.voice, signingRequested: input.signingRequested, jurisdictionState: input.jurisdictionState, localDate: input.localDate }));
    const reservation = await db.transaction(async tx => {
      let row = await readSession(tx, identity, input.id, true);
      const [turn] = await rows<Turn>(tx, sql`SELECT requestHash,baseOutputHash,status,reply,kind FROM kaiConciergeTurns WHERE sessionId=${row.id} AND turnId=${input.turnId} FOR UPDATE`);
      if (turn && turn.requestHash !== requestHash) throw new TRPCError({ code: "CONFLICT", message: "That request ID belongs to different words. Keep the original request or start a new turn." });
      if (turn?.status === "completed") return { row, cached: turn, recovering: false, priorStatus: row.status, documentFingerprint: documentFingerprint(stateOf(row)) };
      if (turn && row.lastTurnId !== input.turnId) throw new TRPCError({ code: "CONFLICT", message: "A newer conversation turn has started. Continue from the latest reply; this older request will not replace it." });
      if (row.lockId && row.lockUntil && new Date(row.lockUntil).getTime() > Date.now()) throw new TRPCError({ code: "CONFLICT", message: "Kai is still working on this conversation. Wait for the current reply." });
      if (!turn) assertWritable(row, input.expectedVersion);
      const job = await readJob(tx, row);
      let state = stateOf(row);
      const priorStatus = row.status, priorDocument = documentFingerprint(state);
      if (!turn) {
        state = conciergeStateSchema.parse({ ...state, input: "", messages: [...state.messages, { role: "user", content: input.prompt }], signingRequested: input.signingRequested ?? state.signingRequested, jurisdictionState: input.jurisdictionState ?? state.jurisdictionState });
        await tx.execute(sql`INSERT INTO kaiConciergeTurns (sessionId,turnId,requestHash,baseOutputHash,status) VALUES (${row.id},${input.turnId},${requestHash},${hash(job?.output || "")},'working')`);
      } else await tx.execute(sql`UPDATE kaiConciergeTurns SET status='working',error=NULL WHERE sessionId=${row.id} AND turnId=${input.turnId}`);
      row = await updateState(tx, row, state, "working", null, false);
      await tx.execute(sql`UPDATE kaiConciergeSessions SET lastTurnId=${input.turnId},lockId=${token},lockUntil=NOW()+INTERVAL 65 SECOND WHERE id=${row.id} AND ownerId=${row.ownerId} AND actorId=${row.actorId}`);
      return { row, cached: null, recovering: !!turn && !!job?.output && turn.baseOutputHash !== hash(job.output), priorStatus, documentFingerprint: priorDocument };
    });
    if (reservation.cached) return { session: await snapshot(db, reservation.row), reply: reservation.cached.reply || "Your previous request is saved.", charged: false, kind: reservation.cached.kind || "answer" };
    let row = reservation.row, state = stateOf(row), reply = "", kind = "answer", charged = false;
    try {
      const job = await readJob(db, row);
      const action = row.mode === "help" ? "discuss" : input.action === "discuss" ? "discuss" : job?.output ? "revise" : "generate";
      const response = reservation.recovering && job?.output ? { reply: job.output, kind: row.mode === "review" ? "review" : "document", completed: true, charged: false, concierge: undefined } : await kaiRouter.createCaller(originalContext(ctx)).chat({ mode: row.mode, workflowId: row.workflowId, action, concierge: true, voice: input.voice, localDate: input.localDate, signingRequested: state.signingRequested, jurisdictionState: state.jurisdictionState, messages: conciergeContext(state.messages, state.body, job?.output || "") });
      kind = response.kind; charged = response.charged;
      const metadata = "concierge" in response ? response.concierge as { title?: string; signers?: ConciergeSigner[] } | undefined : undefined;
      if (metadata?.signers) state.signers = groundedConciergeSigners(metadata.signers, state.messages, state.signers);
      if (metadata?.title?.trim()) state.title = metadata.title.trim().slice(0, 255);
      if (["document", "revision", "review"].includes(kind)) {
        state.body = response.reply; state.title ||= titleFrom(response.reply, state.messages.find(message => message.role === "user")?.content.split(/[\n.!?]/)[0].slice(0, 100) || "Kai document");
        reply = row.mode === "review" ? "I've saved your review. We can keep refining it in this conversation." : "I've drafted your document and kept the details with this conversation. I'll prepare its design and keep working with you here.";
      } else reply = response.reply;
      const unchangedPreparation = reservation.priorStatus === "prepared" && reservation.documentFingerprint === documentFingerprint(state) && !["document", "revision"].includes(kind);
      const finalStatus = unchangedPreparation ? "prepared" : state.body ? "draft" : "collecting";
      state.messages.push({ role: "assistant", content: reply });
      row = await db.transaction(async tx => {
        const current = await readSession(tx, identity, row.id, true); if (current.lockId !== token) throw conflict();
        return updateState(tx, current, state, finalStatus, null, false);
      });
      let navigate: string | undefined;
      if (row.mode === "draft" && ["document", "revision"].includes(kind)) {
        try { const documentId = await renderDraft(db, ctx, row, state, token, false); navigate = `/studio?draft=${documentId}`; }
        catch (error) {
          const message = error instanceof Error ? error.message : "PDF export is temporarily unavailable.";
          row = await db.transaction(async tx => { const current = await readSession(tx, identity, row.id, true); if (current.lockId !== token) throw conflict(); return updateState(tx, current, state, "draft", `Your draft and conversation are saved. PDF preparation needs another attempt: ${message}`, false); });
          reply = "Your complete draft and notes are saved. The PDF could not finish yet; I can retry its design without another document credit.";
          state.messages[state.messages.length - 1] = { role: "assistant", content: reply };
        }
      }
      const final = await db.transaction(async tx => {
        const current = await readSession(tx, identity, row.id, true); if (current.lockId !== token) throw conflict();
        await tx.execute(sql`UPDATE kaiConciergeTurns SET status='completed',reply=${reply},kind=${kind},error=NULL WHERE sessionId=${row.id} AND turnId=${input.turnId}`);
        return updateState(tx, current, state, finalStatus, current.lastError);
      });
      return { session: await snapshot(db, final), reply, charged, kind, ...(navigate ? { navigate } : {}) };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Kai could not complete this request.";
      await db.transaction(async tx => {
        const current = await readSession(tx, identity, row.id, true);
        if (current.lockId !== token) return;
        await tx.execute(sql`UPDATE kaiConciergeTurns SET status='failed',error=${message.slice(0, 4000)} WHERE sessionId=${row.id} AND turnId=${input.turnId}`);
        await updateState(tx, current, { ...stateOf(current), input: input.prompt }, "error", message.slice(0, 4000));
      });
      throw error;
    }
  }),
  prepare: workspaceProcedure.input(conciergePrepareSchema).mutation(async ({ ctx, input }): Promise<ConciergePrepareResult> => {
    const db = await database(), identity = scope(ctx), token = randomUUID();
    let row = await db.transaction(async tx => {
      const current = await readSession(tx, identity, input.id, true); assertWritable(current, input.expectedVersion);
      if(current.mode!=="draft")throw new TRPCError({code:"BAD_REQUEST",message:"Start a document conversation to prepare signatures. This review or help conversation remains saved."});
      const state = conciergeStateSchema.parse({ ...stateOf(current), ...(input.title !== undefined ? { title: input.title } : {}), ...(input.body !== undefined ? { body: input.body } : {}), ...(input.signers ? { signers: input.signers } : {}), ...(input.prepare ? { signingRequested: true } : {}) });
      const saved = await updateState(tx, current, state, "working", null, false);
      await tx.execute(sql`UPDATE kaiConciergeSessions SET lockId=${token},lockUntil=NOW()+INTERVAL 65 SECOND WHERE id=${current.id} AND ownerId=${current.ownerId} AND actorId=${current.actorId}`);
      return saved;
    });
    const state = stateOf(row);
    try {
      const questions = input.prepare ? conciergeSigningQuestions(state) : [];
      const ready = input.prepare && !questions.length;
      const documentId = await renderDraft(db, ctx, row, state, token, ready);
      const preparationReply = questions[0] || (ready ? "Your document, recipients, signature and date fields are ready for final review. You can keep talking to me here; nothing has been sent or signed." : "");
      if (preparationReply && state.messages.at(-1)?.content !== preparationReply) state.messages.push({ role: "assistant", content: preparationReply });
      row = await db.transaction(async tx => { const current = await readSession(tx, identity, row.id, true); if (current.lockId !== token) throw conflict(); return updateState(tx, current, state, ready ? "prepared" : "draft"); });
      return { session: await snapshot(db, row), navigate: ready ? `/send/${documentId}?kai=1` : `/studio?draft=${documentId}`, ...(questions.length ? { missing: questions } : {}) };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Document preparation could not finish.";
      await db.transaction(async tx => { const current = await readSession(tx, identity, row.id, true); if (current.lockId === token) await updateState(tx, current, state, state.body ? "draft" : "error", message.slice(0, 4000)); });
      throw error;
    }
  }),
});
