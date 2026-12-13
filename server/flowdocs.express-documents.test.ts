import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SQL } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import type { TrpcContext } from "./_core/context";
import { createExpressStarter, EXPRESS_CATEGORIES, findExpressPlaceholders, inferExpressCategory, parseExpressDraft, type ExpressInput } from "../shared/expressDocuments";

const mocks = vi.hoisted(() => ({ execute: vi.fn(), allowance: vi.fn(), preferences: vi.fn() }));
vi.mock("./db", () => ({ getDb: async () => ({ execute: mocks.execute, transaction: async (callback: (tx: { execute: typeof mocks.execute }) => unknown) => callback({ execute: mocks.execute }) }) }));
vi.mock("./kai", () => ({ kaiAllowance: mocks.allowance, requestCap: (limit: number) => limit * 15 }));
vi.mock("./workspace", () => ({ getWorkspacePreferences: mocks.preferences }));
import { expressJobId, expressRouter, requestExpressDraft, expressProviderPayload } from "./expressDocuments";

const input: ExpressInput = { prompt: "Write a welcome letter to Jordan for Acme's Monday orientation at 10 AM.", category: "letter", mode: "ai", workflowId: "00000000-0000-4000-8000-000000000001" };
const complete = { title: "Welcome to Acme", body: "Dear Jordan,\n\nWelcome to Acme. Your orientation is Monday at 10 AM. We look forward to meeting you and introducing you to the team.\n\nSincerely,\nThe Acme Team", category: "letter", missingDetails: [] as string[], signerRoles: [] as string[] };
type Ledger = { used: number; requests: number; lockId: string | null; busy: number; cooldown: number };
const dialect = new MySqlDialect();
let ledgers: Map<number, Ledger>, jobs: Map<string, string | null>;
const ledgerFor = (id = 42) => {
  if (!ledgers.has(id)) ledgers.set(id, { used: 0, requests: 0, lockId: null, busy: 0, cooldown: 0 });
  return ledgers.get(id)!;
};
function caller(id: number | null = 42) {
  const user = id === null ? null : { id, openId: `google:${id}`, name: "Test User", email: `test${id}@example.test`, loginMethod: "google", role: "user" as const, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() };
  return expressRouter.createCaller({ user, req: { headers: {} } as TrpcContext["req"], res: {} as TrpcContext["res"] });
}
function provider(document: unknown = complete, finish = "stop") {
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ finish_reason: finish, message: { content: JSON.stringify(document) } }] }) });
  vi.stubGlobal("fetch", fetch); return fetch;
}

describe("Express document generation", () => {
  beforeEach(() => {
    vi.resetAllMocks(); vi.stubEnv("OPENAI_API_KEY", "synthetic-key"); vi.stubEnv("KAI_MODEL", "synthetic-model"); vi.stubEnv("KAI_EXPRESS_MODEL", "");
    mocks.allowance.mockResolvedValue({ limit: 3, tier: "free" });
    mocks.preferences.mockResolvedValue({ organizationName: "Acme", workspaceName: "Acme workspace", sendingPaused: false });
    ledgers = new Map(); jobs = new Map();
    mocks.execute.mockImplementation(async (query: SQL) => {
      const { sql, params } = dialect.sqlToQuery(query);
      if (sql.startsWith("SELECT output")) return [[{ output: jobs.get(`${params[0]}:${params[1]}`) ?? null }]];
      if (sql.startsWith("SELECT used")) return [[ledgerFor(Number(params[0]))]];
      if (sql.startsWith("SELECT lockId")) return [[{ lockId: ledgerFor(Number(params[0])).lockId }]];
      if (sql.startsWith("INSERT INTO kaiCreditJobs")) { const key = `${params[0]}:${params[1]}`; if (!jobs.has(key)) jobs.set(key, null); }
      if (sql.startsWith("UPDATE kaiCreditUsage SET requests=")) { const ledger = ledgerFor(Number(params[1])); ledger.requests++; ledger.lockId = String(params[0]); ledger.busy = 1; }
      if (sql.startsWith("UPDATE kaiCreditUsage SET used=")) ledgerFor(Number(params[0])).used++;
      if (sql.startsWith("UPDATE kaiCreditUsage SET lockId=NULL")) { const ledger = ledgerFor(Number(params[0])); if (ledger.lockId === params[2]) { ledger.lockId = null; ledger.busy = 0; } }
      if (sql.startsWith("UPDATE kaiCreditJobs SET output=")) { const key = `${params[1]}:${params[2]}`; if (jobs.get(key)) return [{ affectedRows: 0 }]; jobs.set(key, String(params[0])); }
      return [{ affectedRows: 1 }];
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });

  it("requires authentication without accessing account data or the provider", async () => {
    const fetch = provider();
    await expect(caller(null).generate(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(mocks.preferences).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
  });
  it("persists one complete AI result and charges exactly once across retries", async () => {
    const fetch = provider();
    const first = await caller().generate(input);
    expect(first).toMatchObject({ ...complete, source: "ai", charged: true, reused: false });
    expect(first.elapsedMs).toBeLessThan(1000);
    expect(await caller().generate(input)).toMatchObject({ source: "ai", charged: false, reused: true });
    expect(ledgerFor().used).toBe(1); expect(ledgerFor().requests).toBe(1); expect(ledgerFor().lockId).toBeNull(); expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("scopes the same workflow UUID to the authenticated owner", async () => {
    const fetch = provider();
    await caller(42).generate(input); await caller(43).generate(input);
    expect(expressJobId(42,input.workflowId)).not.toBe(expressJobId(43,input.workflowId));
    expect(ledgerFor(42).used).toBe(1); expect(ledgerFor(43).used).toBe(1); expect(fetch).toHaveBeenCalledTimes(2);
    expect(mocks.preferences).toHaveBeenNthCalledWith(1,42); expect(mocks.preferences).toHaveBeenNthCalledWith(2,43);
    for (const call of mocks.execute.mock.calls) {
      const query = dialect.sqlToQuery(call[0]);
      if (query.sql.includes("WHERE")) expect(query.sql).toContain("userId=");
    }
  });
  it("rejects changed input reusing a completed request id without another charge", async () => {
    const fetch = provider(); await caller().generate(input);
    await expect(caller().generate({ ...input, prompt: "Create a different document." })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(ledgerFor().used).toBe(1); expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("reuses a saved result even if AI configuration or the allowance is subsequently unavailable", async () => {
    const fetch = provider(); await caller().generate(input);
    vi.stubEnv("OPENAI_API_KEY", ""); mocks.allowance.mockResolvedValue({ limit: 0, tier: "none" });
    expect(await caller().generate(input)).toMatchObject({ source: "ai", reused: true, charged: false });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("leaves incomplete AI drafts uncharged and makes every missing fact visible in the body", async () => {
    provider({ ...complete, missingDetails: ["Recipient address"] });
    const result = await caller().generate(input);
    expect(result).toMatchObject({ source: "ai", charged: false, missingDetails: ["Recipient address"] });
    expect(result.body).toContain("[Recipient address]"); expect(ledgerFor().used).toBe(0); expect(ledgerFor().lockId).toBeNull();
  });
  it("uses a clearly labeled starter for malformed or truncated provider output without charging", async () => {
    const fetch = provider(complete, "length");
    const result = await caller().generate(input);
    expect(result.source).toBe("starter"); expect(result.charged).toBe(false); expect(result.notice).toContain("editable starter");
    expect(ledgerFor().used).toBe(0); expect(ledgerFor().requests).toBe(1); expect(ledgerFor().lockId).toBeNull(); expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("never interprets a provider refusal as a completed document", async () => {
    vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{finish_reason:"stop",message:{content:JSON.stringify(complete),refusal:"Cannot comply"}}]})}));
    const result=await caller().generate(input);
    expect(result.source).toBe("starter"); expect(result.charged).toBe(false); expect(ledgerFor().used).toBe(0);
  });
  it("keeps manual starters available with no provider calls, credits or request reservation", async () => {
    const fetch = provider();
    const result = await caller().generate({ ...input, mode: "starter" });
    expect(result).toMatchObject({ source: "starter", charged: false }); expect(result.body).toContain("Acme");
    expect(fetch).not.toHaveBeenCalled(); expect(mocks.execute).not.toHaveBeenCalled(); expect(mocks.allowance).not.toHaveBeenCalled();
  });
  it("provides a free starter when the allowance is exhausted", async () => {
    const fetch = provider(); ledgerFor().used = 3;
    const result = await caller().generate(input);
    expect(result).toMatchObject({ source: "starter", charged: false }); expect(result.notice).toContain("monthly AI document credits");
    expect(ledgerFor().used).toBe(3); expect(ledgerFor().requests).toBe(0); expect(fetch).not.toHaveBeenCalled();
  });
  it("serializes against existing Kai work and honors a short account cooldown", async () => {
    const fetch = provider(); ledgerFor().busy = 1;
    await expect(caller().generate(input)).rejects.toMatchObject({ code: "CONFLICT" });
    ledgerFor().busy = 0; ledgerFor().cooldown = 1;
    await expect(caller().generate(input)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    expect(ledgerFor().used).toBe(0); expect(ledgerFor().requests).toBe(0); expect(fetch).not.toHaveBeenCalled();
  });
  it("enforces the provider deadline even when fetch ignores AbortSignal", async () => {
    vi.useFakeTimers(); const fetch = vi.fn().mockImplementation(() => new Promise(() => {})); vi.stubGlobal("fetch", fetch);
    const pending = requestExpressDraft(input, "Acme", 25);
    const failure = expect(pending).rejects.toThrow("express_timeout");
    await vi.advanceTimersByTimeAsync(26); await failure;
    expect(fetch).toHaveBeenCalledTimes(1); expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  });
  it("returns a truthful starter by the deadline, releases the account lock and never charges", async () => {
    vi.useFakeTimers(); const fetch = vi.fn().mockImplementation(() => new Promise(() => {})); vi.stubGlobal("fetch", fetch);
    const pending = caller().generate(input);
    await vi.advanceTimersByTimeAsync(22_001);
    const result = await pending;
    expect(result).toMatchObject({ source: "starter", charged: false, reused: false });
    expect(result.notice).toContain("time limit"); expect(result.elapsedMs).toBeLessThan(30_000);
    expect(ledgerFor().used).toBe(0); expect(ledgerFor().requests).toBe(1); expect(ledgerFor().lockId).toBeNull();
    expect(await caller().generate(input)).toMatchObject({ source: "starter", charged: false, reused: true });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("uses strict structured output with one compact request and no provider-side storage", () => {
    const request = expressProviderPayload(input,"Acme");
    expect(request.store).toBe(false); expect(request.response_format.json_schema.strict).toBe(true);
    expect(request.messages).toHaveLength(2); expect(request.max_completion_tokens).toBe(3000);
    expect(request.messages[1].content).toContain(input.prompt);
  });
});

describe("Express starters and validation", () => {
  it("supports every category instantly without pretending unknown facts are complete", () => {
    const started = performance.now();
    for (let run = 0; run < 100; run++) for (const category of EXPRESS_CATEGORIES) {
      const draft = createExpressStarter(category.id,"","Example organization");
      expect(draft.source).toBe("starter"); expect(draft.category).toBe(category.id);
      expect(draft.missingDetails.length).toBeGreaterThan(0); expect(draft.body).toContain("Example organization");
    }
    expect(performance.now()-started).toBeLessThan(1000);
  });
  it("distinguishes signature-free documents from guardians signing for minors", () => {
    expect(createExpressStarter("invoice").signerRoles).toEqual([]);
    expect(createExpressStarter("minutes").signerRoles).toEqual([]);
    expect(createExpressStarter("auto","A field trip permission form for children").signerRoles).toEqual(["Parent or guardian"]);
    expect(inferExpressCategory("Create a skating rink waiver")).toBe("consent");
    expect(inferExpressCategory("Operations meeting minutes")).toBe("minutes");
  });
  it("detects unresolved facts while allowing numeric references and Markdown links", () => {
    expect(findExpressPlaceholders("[Client name] [1] [1, 2] [Read guide](https://example.test) [Email](mailto:hello@example.test) [Client name]"))
      .toEqual(["[Client name]"]);
  });
  it("normalizes missing details and rejects HTML, invalid categories and incomplete JSON", () => {
    expect(parseExpressDraft(JSON.stringify({ ...complete, body: complete.body+"\nAddress: [Recipient address]", missingDetails:["Recipient address"] })).missingDetails).toEqual(["Recipient address"]);
    expect(() => parseExpressDraft(JSON.stringify({ ...complete, body: complete.body+"<script>alert(1)</script>" }))).toThrow();
    expect(() => parseExpressDraft(JSON.stringify({ ...complete, category: "government-certified" }))).toThrow();
    expect(() => parseExpressDraft('{"title":"Incomplete"')).toThrow();
    expect(parseExpressDraft(JSON.stringify({ ...complete, missingDetails: ["1"] })).missingDetails).toEqual(["Required detail 1"]);
    expect(() => parseExpressDraft(JSON.stringify({ ...complete, missingDetails: ["[]"] }))).toThrow();
  });
});
