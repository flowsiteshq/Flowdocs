import {afterEach,describe,expect,it,vi} from "vitest";
import {requestKaiCompletion,requestKaiProviderJson} from "./kaiProvider";
import {KAI_PROVIDER_BUDGET_MS,KAI_REQUEST_BUDGET_MS,remainingKaiBudget} from "./kaiDeadline";
import {currentAgreementResearch,researchJurisdiction} from "./jurisdictionResearch";

const payload={model:"synthetic",store:false as const,max_completion_tokens:4000,messages:[{role:"user",content:"Fictional agreement"}]};
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();});

describe("bounded Kai provider work",()=>{
 it("aborts a stalled fetch at the single provider deadline without a hidden retry",async()=>{
  vi.useFakeTimers();
  let signal:AbortSignal|undefined;
  const fetch=vi.fn((_url:unknown,init:RequestInit)=>{signal=init.signal as AbortSignal;return new Promise<Response>(()=>{});});
  vi.stubGlobal("fetch",fetch);
  const pending=requestKaiCompletion(payload,"synthetic","generate","draft");
  const assertion=expect(pending).rejects.toMatchObject({stage:"provider_timeout"});
  await vi.advanceTimersByTimeAsync(KAI_PROVIDER_BUDGET_MS);
  await assertion;
  expect(signal?.aborted).toBe(true);expect(fetch).toHaveBeenCalledTimes(1);
 });

 it("bounds reading the response body after headers have arrived",async()=>{
  vi.useFakeTimers();
  let signal:AbortSignal|undefined;
  const fetch=vi.fn((_url:unknown,init:RequestInit)=>{signal=init.signal as AbortSignal;return Promise.resolve({ok:true,json:()=>new Promise(()=>{})});});
  vi.stubGlobal("fetch",fetch);
  const assertion=expect(requestKaiProviderJson(payload,"synthetic",700)).rejects.toMatchObject({stage:"provider_timeout"});
  await vi.advanceTimersByTimeAsync(700);await assertion;
  expect(signal?.aborted).toBe(true);expect(fetch).toHaveBeenCalledTimes(1);
 });

 it.each(["length","content_filter",null,"tool_calls"])("rejects non-complete termination %s even with syntactically valid content",async finish_reason=>{
  const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{finish_reason,message:{content:JSON.stringify({kind:"document",reply:"Partial agreement"})}}]})});
  vi.stubGlobal("fetch",fetch);
  await expect(requestKaiCompletion(payload,"synthetic","generate","draft")).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(1);
 });

 it("uses the elapsed shared budget instead of starting another full timeout",()=>{
  vi.useFakeTimers();vi.setSystemTime(10_000);
  const started=Date.now();
  vi.setSystemTime(17_000);
  expect(remainingKaiBudget(started)).toBe(18_000);
  vi.setSystemTime(10_000+KAI_REQUEST_BUDGET_MS);
  expect(()=>remainingKaiBudget(started)).toThrow("provider_timeout");
 });

 it("aborts official-source research when its response body stalls",async()=>{
  vi.useFakeTimers();
  const fetch=vi.fn().mockResolvedValue({ok:true,json:()=>new Promise(()=>{})});vi.stubGlobal("fetch",fetch);
  const assertion=expect(researchJurisdiction({state:"WY",category:"services"},500)).rejects.toMatchObject({stage:"research_timeout"});
  await vi.advanceTimersByTimeAsync(500);await assertion;
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
 });

 it("does not let a caller joining public research exceed its own remaining time",async()=>{
  vi.useFakeTimers();
  const fetch=vi.fn().mockResolvedValue({ok:true,json:()=>new Promise(()=>{})});vi.stubGlobal("fetch",fetch);
  const long=currentAgreementResearch({state:"VT",category:"services"},8000);
  const longAssertion=expect(long).rejects.toMatchObject({stage:"research_timeout"});
  const short=currentAgreementResearch({state:"VT",category:"services"},500);
  const shortAssertion=expect(short).rejects.toMatchObject({stage:"research_timeout"});
  await vi.advanceTimersByTimeAsync(500);await shortAssertion;
  expect(fetch).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(7500);await longAssertion;
 });
});
