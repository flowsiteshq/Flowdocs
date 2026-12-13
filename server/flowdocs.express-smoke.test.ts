import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("./expressDocuments", () => ({ requestExpressDraft: mocks.request }));
import { runExpressSmokeTest } from "./expressSmoke";

describe("opt-in synthetic Express diagnostic", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("KAI_EXPRESS_SMOKE_TEST","true");
    vi.stubEnv("OPENAI_API_KEY","synthetic-secret-never-log");
    vi.stubEnv("KAI_MODEL","synthetic-model");
    vi.stubEnv("KAI_EXPRESS_MODEL","");
    vi.spyOn(console,"info").mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

  it("does nothing unless explicitly enabled", async () => {
    vi.stubEnv("KAI_EXPRESS_SMOKE_TEST","false");
    expect(await runExpressSmokeTest()).toEqual([]);
    expect(mocks.request).not.toHaveBeenCalled(); expect(console.info).not.toHaveBeenCalled();
  });
  it("runs four fictional cases with at most two requests at a time and logs only metrics", async () => {
    let active = 0, maximum = 0;
    mocks.request.mockImplementation(async input => {
      active++; maximum = Math.max(maximum,active);
      await Promise.resolve(); active--;
      return { title: "QA draft", body: input.prompt, category: input.category, missingDetails: [], signerRoles: input.category === "consent" ? ["Parent or guardian"] : input.category === "agreement" ? ["Provider","Client"] : [], source: "ai" };
    });
    const reports = await runExpressSmokeTest();
    expect(reports.map(report => report.caseId)).toEqual(["letter","agreement","invoice","guardian_consent"]);
    expect(reports.every(report => report.status === "complete")).toBe(true);
    expect(maximum).toBe(2); expect(mocks.request).toHaveBeenCalledTimes(4);
    for (const report of reports) expect(Object.keys(report).sort()).toEqual(["caseId","status","elapsedMs","characterCount","requiredFactChecks"].sort());
    const logged = vi.mocked(console.info).mock.calls.flat().join(" ");
    expect(logged).not.toMatch(/synthetic-secret-never-log|Example Harbor|Casey Morgan|team@example|prompt|body|Authorization/);
    expect(logged).toContain("KAI_EXPRESS_SMOKE");
    expect(logged).toContain('"model":"synthetic-model"');
  });
  it("reports timeouts and missing facts without content or raw errors", async () => {
    mocks.request.mockRejectedValueOnce(new Error("express_timeout"));
    mocks.request.mockRejectedValueOnce(new Error("secret provider error should not be logged"));
    mocks.request.mockResolvedValue({ title:"QA draft",body:"Incomplete fictional draft",category:"invoice",missingDetails:["Price"],signerRoles:[],source:"ai" });
    const reports = await runExpressSmokeTest();
    expect(reports[0].status).toBe("timeout"); expect(reports[1].status).toBe("incomplete");
    expect(reports[2].status).toBe("incomplete"); expect(reports[2].requiredFactChecks.noMissingDetails).toBe(false);
    expect(vi.mocked(console.info).mock.calls.flat().join(" ")).not.toMatch(/secret provider error|Incomplete fictional draft/);
  });
  it("reports missing configuration without contacting a provider", async () => {
    vi.stubEnv("OPENAI_API_KEY","");
    const reports=await runExpressSmokeTest();
    expect(reports).toHaveLength(4); expect(reports.every(report => !report.requiredFactChecks.configurationPresent)).toBe(true);
    expect(mocks.request).not.toHaveBeenCalled();
  });
});
