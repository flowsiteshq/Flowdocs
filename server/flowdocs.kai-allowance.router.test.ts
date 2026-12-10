import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
import type {TrpcContext} from "./_core/context";
const mocks=vi.hoisted(()=>({execute:vi.fn(),subscription:vi.fn()}));
vi.mock("./db",()=>({getDb:async()=>({execute:mocks.execute})}));
vi.mock("./subscriptions",()=>({accountSubscriptionStatus:mocks.subscription}));
import {kaiRouter} from "./kai";
function caller(authenticated=true){
 const user={id:42,openId:"google:123",name:"Test User",email:"test@example.test",loginMethod:"google",role:"user" as const,createdAt:new Date(),updatedAt:new Date(),lastSignedIn:new Date()};
 return kaiRouter.createCaller({user:authenticated?user:null,req:{headers:{}} as TrpcContext["req"],res:{} as TrpcContext["res"]});
}
const prompt={mode:"draft" as const,messages:[{role:"user" as const,content:"Draft a fictional partnership agreement."}]};
describe("Kai free allowance and response",()=>{
 beforeEach(()=>{vi.resetAllMocks();vi.stubEnv("OPENAI_API_KEY","synthetic");vi.stubEnv("KAI_MODEL","synthetic");mocks.subscription.mockResolvedValue({active:false,planId:null});});
 afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
 it("exposes the unused free allowance to authenticated Google accounts",async()=>{
  mocks.execute.mockResolvedValue([[{used:0}]]);
  expect(await caller().available()).toEqual({configured:true,limit:3,used:0,tier:"free"});
 });
 it("reserves one request and returns the provider's response",async()=>{
  mocks.execute.mockResolvedValueOnce([{affectedRows:1}]).mockResolvedValueOnce([{affectedRows:1}]);
  const provider=vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{message:{content:"Sample agreement"}}]})});
  vi.stubGlobal("fetch",provider);
  expect(await caller().chat(prompt)).toEqual({reply:"Sample agreement"});
  expect(provider).toHaveBeenCalledTimes(1);
  expect(mocks.execute).toHaveBeenCalledTimes(2);
 });
 it("blocks exhausted allowance before any provider request",async()=>{
  mocks.execute.mockResolvedValueOnce([{affectedRows:1}]).mockResolvedValueOnce([{affectedRows:0}]).mockResolvedValueOnce([[{used:3}]]);
  const provider=vi.fn();vi.stubGlobal("fetch",provider);
  await expect(caller().chat(prompt)).rejects.toThrow("monthly AI allowance");
  expect(provider).not.toHaveBeenCalled();
 });
 it("returns the reserved request on provider failure",async()=>{
  mocks.execute.mockResolvedValue([{affectedRows:1}]);
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:false}));
  await expect(caller().chat(prompt)).rejects.toThrow("temporarily unavailable");
  expect(mocks.execute).toHaveBeenCalledTimes(3);
 });
 it("does not expose AI access to unauthenticated visitors",async()=>{
  await expect(caller(false).chat(prompt)).rejects.toThrow();
  expect(mocks.execute).not.toHaveBeenCalled();
 });
});
