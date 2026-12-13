import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import type { SQL } from "drizzle-orm";
import type { TrpcContext } from "./_core/context";
import { conciergeStateSchema } from "../shared/kaiConcierge";

const mocks = vi.hoisted(() => ({ execute: vi.fn(), transaction: vi.fn(), detail: vi.fn(), studioSave: vi.fn(), studioDetail: vi.fn(), access: vi.fn(), subscription: vi.fn() }));
vi.mock("./db", () => ({ getDb: async () => ({ execute: mocks.execute, transaction: mocks.transaction }), getDocumentDetail: mocks.detail }));
vi.mock("./studio", () => ({ studioRouter: { createCaller: () => ({ save: mocks.studioSave, detail: mocks.studioDetail }) } }));
vi.mock("./teamAccess", () => ({ workspaceAccessForRequest: mocks.access, requireWorkspaceRole: vi.fn() }));
vi.mock("./subscriptions", () => ({ accountSubscriptionStatus: mocks.subscription }));
import { kaiConciergeRouter, conciergeContext, conciergeSigningQuestions, groundedConciergeSigners } from "./kaiConcierge";

const dialect = new MySqlDialect();
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const user = (id: number) => ({ id, openId: `google:${id}`, loginMethod: "google", role: "user", name: `Person ${id}`, email: `person${id}@example.test`, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() } as NonNullable<TrpcContext["user"]>);
const owner = user(42);
const caller = (actor = owner) => kaiConciergeRouter.createCaller({ user: actor, req: { headers: {} }, res: {} } as TrpcContext);
let sessions: Map<string, any>, turns: Map<string, any>, jobs: Map<string, any>, documents: Map<number, any>;
let ledger: { used: number; requests: number; lockId: string | null; busy: number; cooldown: number };
let completionFailure: boolean;
let transactionTail: Promise<void>;
function cloneMaps() { return [sessions, turns, jobs, documents].map(map => new Map([...map].map(([key, value]) => [key, structuredClone(value)]))); }
function provider(kind = "document", reply = "## Confidentiality\nMyDojo and Example Company will keep their supplied business plans confidential for three years.") {
  const fn = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ kind, reply, concierge: { title: "MyDojo NDA", signers: [] } }) } }] }) });
  vi.stubGlobal("fetch", fn); return fn;
}

beforeEach(() => {
  vi.resetAllMocks(); vi.stubEnv("OPENAI_API_KEY", "synthetic"); vi.stubEnv("KAI_MODEL", "synthetic");
  sessions = new Map(); turns = new Map(); jobs = new Map(); documents = new Map(); completionFailure = false; transactionTail = Promise.resolve();
  ledger = { used: 0, requests: 0, lockId: null, busy: 0, cooldown: 0 };
  mocks.subscription.mockResolvedValue({ active: false, planId: null });
  mocks.access.mockImplementation(async actor => ({ ownerId: owner.id, owner, actor, role: actor.id === owner.id ? "owner" : "member" }));
  mocks.detail.mockImplementation(async (ownerId, id) => { const document = documents.get(id); return document?.ownerId === ownerId ? { document: structuredClone(document), recipients: [], fields: [] } : undefined; });
  mocks.studioDetail.mockImplementation(async ({ id }) => ({ title: documents.get(id)?.title || "Saved draft", body: documents.get(id)?.body || "Saved body", editable: true, hasPdf: true }));
  mocks.studioSave.mockImplementation(async input => { const document = documents.get(input.id); if (!document || document.status !== "draft") throw new Error("Draft not found"); Object.assign(document, { title: input.title, body: input.body, fileKey: `42/documents/${input.id}/studio-synthetic.pdf`, fileUrl: "/private.pdf", pageCount: input.prepare ? 2 : 1, recipients: input.quickSigners || [] }); return { id: input.id, pageCount: document.pageCount, url: document.fileUrl }; });
  mocks.transaction.mockImplementation(async operation => {
    let unlock!: () => void; const previous = transactionTail; transactionTail = new Promise(resolve => { unlock = resolve; }); await previous;
    const copy = cloneMaps(); const oldLedger = { ...ledger };
    try { return await operation({ execute: mocks.execute }); }
    catch (error) { [sessions, turns, jobs, documents] = copy as [Map<string, any>, Map<string, any>, Map<string, any>, Map<number, any>]; ledger = oldLedger; throw error; }
    finally { unlock(); }
  });
  mocks.execute.mockImplementation(async (query: SQL) => {
    const { sql: q, params: p } = dialect.sqlToQuery(query);
    if (q.startsWith("SELECT * FROM kaiConciergeSessions")) {
      let values = [...sessions.values()];
      if (q.includes("WHERE id=")) values = values.filter(row => row.id === p[0] && row.ownerId === p[1] && row.actorId === p[2]);
      else { values = values.filter(row => row.ownerId === p[0] && row.actorId === p[1]); if (q.includes("AND workflowId=")) values = values.filter(row => row.workflowId === p[2]); if (q.includes("AND documentId=")) values = values.filter(row => row.documentId === p.at(-1)); }
      values.sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt));
      return [values.map(row => structuredClone(row))];
    }
    if (q.startsWith("INSERT INTO kaiConciergeSessions")) {
      if (![...sessions.values()].some(row => row.ownerId === p[1] && row.actorId === p[2] && row.workflowId === p[3])) sessions.set(String(p[0]), { id: p[0], ownerId: p[1], actorId: p[2], workflowId: p[3], mode: p[4], documentId: p[5], data: p[6], status: p[7], version: 0, lastError: null, lastTurnId: null, lockId: null, lockUntil: null, updatedAt: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE kaiConciergeSessions SET data=")) { const row = sessions.get(String(p[3])); Object.assign(row, { data: p[0], status: p[1], lastError: p[2], version: row.version + 1, updatedAt: new Date() }); if (q.includes("lockId=NULL")) Object.assign(row, { lockId: null, lockUntil: null }); return [{ affectedRows: 1 }]; }
    if (q.startsWith("UPDATE kaiConciergeSessions SET lastTurnId=")) { Object.assign(sessions.get(String(p[2])), { lastTurnId: p[0], lockId: p[1], lockUntil: new Date(Date.now() + 65000) }); return [{ affectedRows: 1 }]; }
    if (q.startsWith("UPDATE kaiConciergeSessions SET lockId=")) { Object.assign(sessions.get(String(p[1])), { lockId: p[0], lockUntil: new Date(Date.now() + 65000) }); return [{ affectedRows: 1 }]; }
    if (q.startsWith("UPDATE kaiConciergeSessions SET documentId=")) { sessions.get(String(p[1])).documentId = p[0]; return [{ affectedRows: 1 }]; }
    if (q.startsWith("SELECT requestHash")) { const row = turns.get(`${p[0]}:${p[1]}`); return [row ? [structuredClone(row)] : []]; }
    if (q.startsWith("INSERT INTO kaiConciergeTurns")) { turns.set(`${p[0]}:${p[1]}`, { requestHash: p[2], baseOutputHash: p[3], status: "working", reply: null, kind: null }); return [{ affectedRows: 1 }]; }
    if (q.startsWith("UPDATE kaiConciergeTurns SET status='working'")) { Object.assign(turns.get(`${p[0]}:${p[1]}`), { status: "working", error: null }); return [{ affectedRows: 1 }]; }
    if (q.startsWith("UPDATE kaiConciergeTurns SET status='completed'")) { if (completionFailure) { completionFailure = false; throw new Error("Synthetic persistence interruption"); } Object.assign(turns.get(`${p[2]}:${p[3]}`), { status: "completed", reply: p[0], kind: p[1] }); return [{ affectedRows: 1 }]; }
    if (q.startsWith("UPDATE kaiConciergeTurns SET status='failed'")) { Object.assign(turns.get(`${p[1]}:${p[2]}`), { status: "failed", error: p[0] }); return [{ affectedRows: 1 }]; }
    if (q.startsWith("SELECT workflowId,mode,output")) return [[...jobs.values()].filter(job => job.userId === p[0] && job.output && (!q.includes("AND output=") || job.output === p[1]))];
    if (q.startsWith("SELECT mode,output,revisions")) { const job = jobs.get(`${p[0]}:${p[1]}`); return [job ? [structuredClone(job)] : []]; }
    if (q.startsWith("INSERT INTO kaiCreditJobs")) { const key = `${p[0]}:${p[1]}`; if (!jobs.has(key)) jobs.set(key, { userId: p[0], workflowId: p[1], mode: p[2], output: null, revisions: 0 }); return [{ affectedRows: 1 }]; }
    if (q.startsWith("SELECT used")) return [[ledger]];
    if (q.startsWith("SELECT lockId")) return [[{ lockId: ledger.lockId }]];
    if (q.startsWith("UPDATE kaiCreditUsage SET requests=")) { ledger.requests++; ledger.lockId = String(p[0]); }
    else if (q.startsWith("UPDATE kaiCreditUsage SET lockId=NULL")) ledger.lockId = null;
    else if (q.startsWith("UPDATE kaiCreditUsage SET used=used+1")) ledger.used++;
    else if (q.startsWith("UPDATE kaiCreditJobs SET output=")) { const job = jobs.get(`${p[1]}:${p[2]}`); if (q.includes("AND output IS NULL") && job.output) return [{ affectedRows: 0 }]; job.output = p[0]; if (q.includes("revisions=revisions+1")) job.revisions++; }
    else if (q.startsWith("INSERT INTO documents")) { const id = documents.size + 1; documents.set(id, { id, ownerId: p[0], title: p[1], status: "draft", fileKey: null, pageCount: 1 }); return [{ insertId: id }]; }
    else if (!q.startsWith("INSERT INTO documentEvents") && !q.startsWith("INSERT INTO kaiCreditUsage")) throw new Error("Unexpected SQL: " + q);
    return [{ affectedRows: 1 }];
  });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("durable Kai concierge routes", () => {
  it("persists user facts and draft input across open, recent and refresh without trusting credit claims", async () => {
    const session = await caller().open({ new: true, legacy: { messages: [{ role: "user", content: "MyDojo and Example Company, three years." }], input: "Finishing this thought" } });
    expect(session).toMatchObject({ completed: false, creditUsed: false, documentId: null, input: "Finishing this thought" });
    const saved = await caller().save({ id: session.id, expectedVersion: session.version, input: "Finishing my full thought" });
    expect(await caller().open({ id: session.id })).toEqual(saved);
    expect((await caller().recent())[0].messages[0].content).toContain("three years");
    await expect(caller().save({ id: session.id, expectedVersion: session.version, input: "stale" })).rejects.toThrow("another tab");
    await expect(caller().save({ id: session.id, expectedVersion: saved.version, messages: [] })).rejects.toThrow("cannot be replaced");
  });
  it("never opens another actor's session and restricts unmatched legacy jobs to their owner", async () => {
    const own = await caller().open({ new: true });
    await expect(caller(user(77)).open({ id: own.id })).rejects.toThrow("not found");
    await expect(caller(user(77)).open({ workflowId: uid(44) })).rejects.toThrow("workspace owner");
    expect(await caller(user(77)).recent()).toEqual([]);
    const theirs = await caller(user(77)).open({ new: true });
    expect(theirs.id).not.toBe(own.id);
  });
  it("recovers a completed legacy workflow from the server without another model request or credit", async () => {
    jobs.set(`42:${uid(1)}`, { userId: 42, workflowId: uid(1), mode: "draft", output: "## Existing agreement\nOriginal known terms.", revisions: 0 });
    const fetch = provider(); const recovered = await caller().open({ workflowId: uid(1), legacy: { messages: [{ role: "user", content: "Original notes" }] } });
    expect(recovered).toMatchObject({ completed: true, creditUsed: true, body: "## Existing agreement\nOriginal known terms." });
    expect(fetch).not.toHaveBeenCalled(); expect(ledger.used).toBe(0);
  });
  it("recovers a saved document's exact existing Kai workflow without spending another credit", async () => {
    const body = "## Existing agreement\nOriginal known terms.";
    jobs.set(`42:${uid(101)}`, { userId: 42, workflowId: uid(101), mode: "draft", output: body, revisions: 0 });
    documents.set(91, { id: 91, ownerId: 42, title: "Saved agreement", status: "draft", body, fileKey: "42/documents/91/studio-old.pdf" });
    const recovered = await caller().open({ documentId: 91 });
    expect(recovered).toMatchObject({ workflowId: uid(101), body, documentId: 91, completed: true, creditUsed: true });
    provider("revision", "## Existing agreement\nUpdated known terms.");
    const revised = await caller().turn({ id: recovered.id, expectedVersion: recovered.version, turnId: uid(102), prompt: "Update the wording." });
    expect(revised.charged).toBe(false); expect(ledger.used).toBe(0); expect(revised.session.documentId).toBe(91);
  });
  it("binds an exact recovered document to its existing unbound conversation while retaining earlier notes", async () => {
    const body = "## Existing agreement\nOriginal known terms.";
    jobs.set(`42:${uid(111)}`, { userId: 42, workflowId: uid(111), mode: "draft", output: body, revisions: 0 });
    const previous = await caller().open({ workflowId: uid(111), legacy: { messages: [{ role: "user", content: "Earlier conversation detail" }] } });
    documents.set(91, { id: 91, ownerId: 42, title: "Saved agreement", status: "draft", body, fileKey: "42/documents/91/studio-old.pdf" });
    const recovered = await caller().open({ documentId: 91 });
    expect(recovered).toMatchObject({ id: previous.id, documentId: 91, workflowId: uid(111), creditUsed: true });
    expect(recovered.messages[0].content).toBe("Earlier conversation detail");
  });
  it("skips Express storage envelopes during automatic legacy recovery", async () => {
    jobs.set(`42:${uid(103)}`, { userId: 42, workflowId: uid(103), mode: "draft", output: JSON.stringify({ format: "flowdocs-express-v1", draft: { source: "starter", body: "[Missing party]" } }), revisions: 0 });
    jobs.set(`42:${uid(104)}`, { userId: 42, workflowId: uid(104), mode: "draft", output: "Saved ordinary Kai agreement.", revisions: 0 });
    const recovered = await caller().open({});
    expect(recovered.body).toBe("Saved ordinary Kai agreement."); expect(recovered.workflowId).toBe(uid(104));
    await expect(caller().open({ workflowId: uid(103) })).rejects.toThrow("Express document format");
  });
  it("merges legacy notes once into an existing workflow without discarding newer input or document text", async () => {
    const start = await caller().open({ new: true, legacy: { messages: [{ role: "user", content: "Change the duration to five years." }], input: "Current unfinished input", body: "Current draft" } });
    const legacy = { messages: [{ role: "user" as const, content: "The duration is three years." }], input: "Earlier unfinished phrase", body: "Stale draft" };
    const merged = await caller().open({ workflowId: start.workflowId, legacy });
    expect(merged.body).toBe("Current draft"); expect(merged.input).toBe("Current unfinished input");
    expect(merged.messages).toHaveLength(3); expect(merged.messages[0].content).toBe("The duration is three years."); expect(merged.messages[1].content).toContain("Earlier unfinished phrase");
    expect(merged.messages.at(-1)?.content).toBe("Change the duration to five years.");
    const repeated = await caller().open({ workflowId: start.workflowId, legacy });
    expect(repeated.messages).toEqual(merged.messages); expect(repeated.version).toBe(merged.version);
    const changedLegacy = { ...legacy, messages: [...legacy.messages, { role: "user" as const, content: "Earlier note: no automatic renewal." }] };
    const importedById = await caller().open({ id: start.id, legacy: changedLegacy });
    expect(importedById.messages.some(message => message.content === "Earlier note: no automatic renewal.")).toBe(true);
    expect(importedById.messages.at(-1)?.content).toBe("Change the duration to five years.");
    const idReplay = await caller().open({ id: start.id, legacy: changedLegacy });
    expect(idReplay.messages).toEqual(importedById.messages); expect(idReplay.version).toBe(importedById.version);
  });
  it("asks a clarification free, then creates, saves and revises the same document for one ledger credit", async () => {
    let fetch = provider("clarification", "Who is the other party?");
    const start = await caller().open({ new: true });
    const one = await caller().turn({ id: start.id, expectedVersion: start.version, turnId: uid(2), prompt: "MyDojo NDA" });
    expect(one).toMatchObject({ charged: false, kind: "clarification", session: { completed: false, documentId: null } });
    fetch = provider();
    const two = await caller().turn({ id: start.id, expectedVersion: one.session.version, turnId: uid(3), prompt: "Example Company. Mutual protection of business plans for three years. Prepare the draft." });
    expect(two).toMatchObject({ charged: true, kind: "document", navigate: "/studio?draft=1", session: { completed: true, documentId: 1, title: "MyDojo NDA" } });
    expect(ledger.used).toBe(1); expect(documents.size).toBe(1);
    const sentContext = JSON.stringify(JSON.parse(fetch.mock.calls[0][1].body).messages);
    expect(sentContext).toContain("MyDojo NDA"); expect(sentContext).toContain("Who is the other party?");
    provider("revision", "## Confidentiality\nMyDojo and Example Company keep business plans confidential for five years.");
    const three = await caller().turn({ id: start.id, expectedVersion: two.session.version, turnId: uid(4), prompt: "Change three years to five years." });
    expect(three).toMatchObject({ charged: false, kind: "revision", session: { workflowId: start.workflowId, documentId: 1 } });
    expect(ledger.used).toBe(1); expect(documents.size).toBe(1); expect(three.session.body).toContain("five years");
  });
  it("replays the same completed turn without a second generation and rejects changed words under its ID", async () => {
    const fetch = provider(); const start = await caller().open({ new: true });
    const request = { id: start.id, expectedVersion: start.version, turnId: uid(5), prompt: "Create a fictional MyDojo NDA." };
    const first = await caller().turn(request); const second = await caller().turn(request);
    expect(second.session.documentId).toBe(first.session.documentId); expect(second.charged).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1); expect(ledger.used).toBe(1);
    await expect(caller().turn({ ...request, prompt: "A different contract" })).rejects.toThrow("different words");
  });
  it("keeps the complete body and one bound document when PDF storage fails, then retries without a credit", async () => {
    provider(); mocks.studioSave.mockRejectedValueOnce(new Error("Synthetic storage failure"));
    const start = await caller().open({ new: true });
    const created = await caller().turn({ id: start.id, expectedVersion: start.version, turnId: uid(6), prompt: "Create MyDojo's fictional NDA." });
    expect(created.session.body).toContain("three years"); expect(created.session.lastError).toContain("Synthetic storage failure");
    expect(created.reply).toContain("without another document credit"); expect(created.session.documentId).toBe(1);
    const prepared = await caller().prepare({ id: start.id, expectedVersion: created.session.version });
    expect(prepared.navigate).toBe("/studio?draft=1"); expect(prepared.session.lastError).toBeNull(); expect(documents.size).toBe(1); expect(ledger.used).toBe(1);
  });
  it("recovers an interrupted post-generation save using the canonical ledger output, without regenerating", async () => {
    const fetch = provider(); const start = await caller().open({ new: true }); completionFailure = true;
    const request = { id: start.id, expectedVersion: start.version, turnId: uid(7), prompt: "Create a fictional NDA." };
    await expect(caller().turn(request)).rejects.toThrow("Synthetic persistence interruption");
    const recovered = await caller().turn(request);
    expect(recovered.session.completed).toBe(true); expect(recovered.charged).toBe(false); expect(fetch).toHaveBeenCalledTimes(1); expect(ledger.used).toBe(1); expect(documents.size).toBe(1);
  });
  it("recovers a paid completed request when the browser refreshes after an interrupted persistence step", async () => {
    const fetch = provider(); const start = await caller().open({ new: true }); completionFailure = true;
    await expect(caller().turn({ id: start.id, expectedVersion: start.version, turnId: uid(107), prompt: "Create a fictional NDA." })).rejects.toThrow("Synthetic persistence interruption");
    const reopened = await caller().open({ id: start.id });
    expect(reopened).toMatchObject({ status: "draft", completed: true, creditUsed: true, input: "" });
    expect(reopened.messages.at(-1)?.content).toContain("recovered your completed document");
    expect(fetch).toHaveBeenCalledTimes(1); expect(ledger.used).toBe(1);
  });
  it("releases an expired process lease on reopen while retaining the unfinished words", async () => {
    const start = await caller().open({ new: true, legacy: { messages: [{ role: "user", content: "Keep these unfinished facts" }] } });
    Object.assign(sessions.get(start.id), { status: "working", lockId: uid(109), lockUntil: new Date(Date.now() - 1000) });
    const reopened = await caller().open({ id: start.id });
    expect(reopened).toMatchObject({ status: "error", input: "Keep these unfinished facts", completed: false });
    expect(reopened.lastError).toContain("conversation and draft are saved"); expect(sessions.get(start.id).lockId).toBeNull();
  });
  it("prepares recipients and signature fields on the same draft, but never sends or signs", async () => {
    provider(); const start = await caller().open({ new: true });
    const created = await caller().turn({ id: start.id, expectedVersion: start.version, turnId: uid(8), prompt: "Create a fictional NDA." });
    const absent = await caller().prepare({ id: start.id, expectedVersion: created.session.version, prepare: true });
    expect(absent.missing?.[0]).toContain("Who needs to sign"); expect(absent.navigate).toBe("/studio?draft=1");
    expect(absent.session.messages.at(-1)?.content).toBe(absent.missing?.[0]);
    const ready = await caller().prepare({ id: start.id, expectedVersion: absent.session.version, prepare: true, signers: [{ name: "Example Person", email: "example@example.test" }] });
    expect(ready).toMatchObject({ navigate: "/send/1?kai=1", session: { status: "prepared", documentId: 1, creditUsed: true } });
    expect(mocks.studioSave).toHaveBeenLastCalledWith(expect.objectContaining({ id: 1, prepare: true, quickSigners: [{ name: "Example Person", email: "example@example.test" }] }));
    expect(documents.get(1).status).toBe("draft"); expect(ledger.used).toBe(1);
    provider("answer", "The signature date records when each person signs.");
    const explained = await caller().turn({ id: start.id, expectedVersion: ready.session.version, turnId: uid(108), prompt: "Explain the signature date field.", action: "discuss" });
    expect(explained.session.status).toBe("prepared"); expect(ledger.used).toBe(1);
  });
  it("rejects preparation after the document has been sent without changing its body", async () => {
    provider(); const start = await caller().open({ new: true });
    const created = await caller().turn({ id: start.id, expectedVersion: start.version, turnId: uid(9), prompt: "Create a fictional NDA." });
    documents.get(1).status = "pending"; const body = documents.get(1).body;
    await expect(caller().prepare({ id: start.id, expectedVersion: created.session.version, body: "Changed terms" })).rejects.toThrow("no longer a draft");
    expect(documents.get(1).body).toBe(body); expect(documents.size).toBe(1);
  });
  it("serializes concurrent turns before either can generate a second document", async () => {
    let release!: (value: unknown) => void;
    const fetch = vi.fn().mockImplementation(() => new Promise(resolve => { release = resolve; })); vi.stubGlobal("fetch", fetch);
    const start = await caller().open({ new: true });
    const first = caller().turn({ id: start.id, expectedVersion: start.version, turnId: uid(119), prompt: "Create a fictional NDA." });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await expect(caller().turn({ id: start.id, expectedVersion: start.version, turnId: uid(120), prompt: "Create another thing concurrently." })).rejects.toThrow("still working");
    release({ ok: true, json: async () => ({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ kind: "document", reply: "## Agreement\nExample Company and MyDojo share business plans in confidence.", concierge: { title: "MyDojo NDA", signers: [] } }) } }] }) });
    expect((await first).session.documentId).toBe(1); expect(documents.size).toBe(1); expect(ledger.used).toBe(1);
  });
});

describe("concierge context and recipient boundaries", () => {
  it("preserves earlier question-answer context and manual edits without silently dropping the start", () => {
    const context = conciergeContext([{ role: "user", content: "MyDojo and Example Company" }, { role: "assistant", content: "What duration?" }, { role: "user", content: "Three years" }], "Edited current document", "Old canonical document");
    expect(JSON.stringify(context)).toContain("MyDojo and Example Company"); expect(JSON.stringify(context)).toContain("What duration?"); expect(JSON.stringify(context)).toContain("Edited current document");
    expect(context.at(-1)?.content).toBe("Three years");
    expect(() => conciergeContext([{ role: "user", content: "A".repeat(47001) }, { role: "user", content: "Continue" }])).toThrow("full notes and draft are saved");
  });
  it("accepts only supplied signer identities, preserves confirmed recipients and asks for missing fields", () => {
    const result = groundedConciergeSigners([{ name: "Invented Person", email: "invented@example.test" }, { name: "Example Person", email: "guessed@example.test" }], [{ role: "user", content: "Example Person will sign" }], [{ name: "Known Person", email: "known@example.test" }]);
    expect(result).toEqual([{ name: "Known Person", email: "known@example.test" }, { name: "Example Person", email: "" }]);
    expect(conciergeSigningQuestions(conciergeStateSchema.parse({ body: "Agreed known terms", signers: result }))).toEqual(["What is Example Person's exact email address?"]);
  });
});
