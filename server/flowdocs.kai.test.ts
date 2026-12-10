import { describe,it,expect } from "vitest";
import { kaiLimit,kaiInput,eligibleForFreeKai } from "./kai";
describe("Kai subscription access",()=>{
 it("gates access by active plan and owner test",()=>{
  expect(kaiLimit(false,"business",false)).toBe(0);
  expect(kaiLimit(false,null,false,true)).toBe(3);
  expect(kaiLimit(true,"starter",false,true)).toBe(20);
  expect(kaiLimit(true,"unknown",false,true)).toBe(0);
  expect(eligibleForFreeKai({loginMethod:"google",openId:"google:123",email:"person@example.test"})).toBe(true);
  expect(eligibleForFreeKai({loginMethod:"manus",openId:"google:123",email:"person@example.test"})).toBe(false);
  expect(kaiLimit(true,"starter",false)).toBe(20);
  expect(kaiLimit(true,"professional",false)).toBe(100);
  expect(kaiLimit(true,"business",false)).toBe(250);
  expect(kaiLimit(true,"unknown",false)).toBe(0);
  expect(kaiLimit(false,null,true)).toBe(250);
 });
 it("rejects excess context and invalid final role",()=>{
  expect(kaiInput.safeParse({mode:"review",messages:[{role:"user",content:"Summarize this sample agreement."}]}).success).toBe(true);
  expect(kaiInput.safeParse({mode:"review",messages:[{role:"assistant",content:"test"}]}).success).toBe(false);
  expect(kaiInput.safeParse({mode:"review",messages:Array.from({length:5},()=>({role:"user",content:"x".repeat(12000)}))}).success).toBe(false);
 });
});
