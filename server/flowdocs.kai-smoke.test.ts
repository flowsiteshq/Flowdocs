import { afterEach, describe, expect, it, vi } from "vitest";
import { runKaiSmokeTest } from "./kaiSmoke";
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.restoreAllMocks();});
describe("Kai diagnostics",()=>{
  it("reports a successful model reply without logging the credential",async()=>{
    vi.stubEnv("OPENAI_API_KEY","test-key-placeholder");
    vi.stubEnv("KAI_MODEL","gpt-6-luna");
    const log=vi.spyOn(console,"log").mockImplementation(()=>{});
    vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({model:"gpt-6-luna",choices:[{message:{content:"Kai is connected."}}]}),{status:200})));
    await runKaiSmokeTest();
    expect(log.mock.calls[0]?.[0]).toContain("KAI_SMOKE success");
    expect(log.mock.calls[0]?.[0]).toContain('"expectedReply":true');
    expect(log.mock.calls.flat().join(" ")).not.toContain("test-key-placeholder");
  });
  it("reports rejected requests with status and code without raw error message",async()=>{
    vi.stubEnv("OPENAI_API_KEY","test-key-placeholder");
    vi.stubEnv("KAI_MODEL","gpt-6-luna");
    const log=vi.spyOn(console,"log").mockImplementation(()=>{});
    vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({error:{code:"invalid_api_key",message:"test-key-placeholder"}}),{status:401})));
    await runKaiSmokeTest();
    expect(log.mock.calls[0]?.[0]).toContain("invalid_api_key");
    expect(log.mock.calls.flat().join(" ")).not.toContain("test-key-placeholder");
  });
});
