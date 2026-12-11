import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks=vi.hoisted(()=>({getDb:vi.fn(),getUserByOpenId:vi.fn(),upsertUser:vi.fn(),send:vi.fn(),configured:vi.fn()}));
vi.mock("./db",()=>({getDb:mocks.getDb,getUserByOpenId:mocks.getUserByOpenId,upsertUser:mocks.upsertUser}));
vi.mock("./completionEmails",()=>({sendTransactionalEmail:mocks.send,transactionalEmailConfigured:mocks.configured}));
import { isConfiguredGoogleAdministrator, registerGoogleAccount, welcomeEmailCopy, processWelcomeEmails } from "./welcomeEmails";
import { users, welcomeEmails } from "../drizzle/schema";
const identity={openId:"google:test",email:"test@example.com",name:"Test"};
beforeEach(()=>{vi.resetAllMocks()});
describe("welcome email registration",()=>{
 it("atomically queues one welcome job for the new account",async()=>{
   const values=vi.fn().mockResolvedValueOnce([{insertId:42}]).mockResolvedValueOnce([{}]);
   const insert=vi.fn(()=>({values}));
   mocks.getDb.mockResolvedValue({transaction:async(fn:any)=>fn({insert})});
   mocks.getUserByOpenId.mockResolvedValue(undefined);
   expect(await registerGoogleAccount(identity)).toBe(true);
   expect(insert.mock.calls).toEqual([[users],[welcomeEmails]]);
   expect(values.mock.calls[1][0]).toEqual({userId:42,email:"test@example.com",name:"Test",copyVersion:2});
   expect(mocks.upsertUser).not.toHaveBeenCalled();
 });
 it("grants admin only to the exact configured verified Google email",async()=>{
   vi.stubEnv("FLOWDOCS_PLATFORM_ADMIN_EMAIL","owner@example.com");
   try{
     const transaction=vi.fn();mocks.getDb.mockResolvedValue({transaction});
     mocks.getUserByOpenId.mockResolvedValue({id:42});
     expect(isConfiguredGoogleAdministrator({...identity,email:"OWNER@example.com"})).toBe(true);
     expect(isConfiguredGoogleAdministrator({...identity,email:"owner@example.com.other"})).toBe(false);
     expect(await registerGoogleAccount({...identity,email:"owner@example.com"})).toBe(false);
     expect(mocks.upsertUser).toHaveBeenLastCalledWith(expect.objectContaining({role:"admin"}));
     expect(await registerGoogleAccount(identity)).toBe(false);
     expect(mocks.upsertUser.mock.lastCall?.[0]).not.toHaveProperty("role");
     expect(transaction).not.toHaveBeenCalled();
   }finally{vi.unstubAllEnvs()}
 });
 it("does not grant admin when the configured email is missing",()=>{
   vi.stubEnv("FLOWDOCS_PLATFORM_ADMIN_EMAIL","");
   try{expect(isConfiguredGoogleAdministrator(identity)).toBe(false)}finally{vi.unstubAllEnvs()}
 });
 it("does not send or queue email for an existing account",async()=>{
   const transaction=vi.fn();mocks.getDb.mockResolvedValue({transaction});
   mocks.getUserByOpenId.mockResolvedValue({id:42});
   expect(await registerGoogleAccount(identity)).toBe(false);
   expect(transaction).not.toHaveBeenCalled();
   expect(mocks.upsertUser).toHaveBeenCalledOnce();
 });
 it("handles concurrent duplicate registration without queuing again",async()=>{
   mocks.getUserByOpenId.mockResolvedValueOnce(undefined).mockResolvedValueOnce({id:42});
   mocks.getDb.mockResolvedValue({transaction:vi.fn().mockRejectedValue({cause:{code:"ER_DUP_ENTRY"}})});
   expect(await registerGoogleAccount(identity)).toBe(false);
   expect(mocks.upsertUser).toHaveBeenCalledOnce();
 });
 it("does not proceed with an unpersisted signup when storage fails",async()=>{
   mocks.getDb.mockResolvedValue(undefined);
   await expect(registerGoogleAccount(identity)).rejects.toThrow("Workspace unavailable");
 });
 it("uses personalized escaped HTML and workspace links",()=>{
   const copy=welcomeEmailCopy("<Test>","https://myflowdoc.com");
   expect(copy.html).toContain("&lt;Test&gt;");
   expect(copy.html).not.toContain("<Test>");
   expect(copy.html).toContain("https://myflowdoc.com/dashboard");
   expect(copy.text).toContain("https://myflowdoc.com/support");
   for(const feature of ["Electronic signatures","Kai AI","Document templates","Design Studio","Document management"]){expect(copy.html).toContain(feature);expect(copy.text).toContain(feature)}
   expect(welcomeEmailCopy("Test","https://myflowdoc.com",1).html).not.toContain("Explore what you can do with FlowDocs");
 });
 it("skips delivery if email is not configured",async()=>{
   mocks.configured.mockReturnValue(false);
   await processWelcomeEmails();
   expect(mocks.getDb).not.toHaveBeenCalled();
   expect(mocks.send).not.toHaveBeenCalled();
 });
});

describe("welcome delivery",()=>{
  function queuedJob(){
    const job={userId:42,email:"test@example.com",name:"Test",copyVersion:2,state:"queued",attempts:0,nextAt:new Date(Date.now()-1000),createdAt:new Date()};
    const updates:unknown[]=[];
    const set=vi.fn((value:unknown)=>{updates.push(value);return {where:vi.fn().mockResolvedValue(undefined)}});
    const tx={select:()=>({from:()=>({where:()=>({for:async()=>[job]})})}),update:()=>({set})};
    mocks.getDb.mockResolvedValue({select:()=>({from:()=>({where:()=>({orderBy:()=>({limit:async()=>[job]})})})}),transaction:async(fn:any)=>fn(tx),update:()=>({set})});
    mocks.configured.mockReturnValue(true);
    vi.stubEnv("FLOWDOCS_PUBLIC_URL","https://myflowdoc.com");
    return updates;
  }
  it("sends with stable provider idempotency key and records acceptance",async()=>{
    const updates=queuedJob();mocks.send.mockResolvedValue({ok:true,retryable:false});
    try{
      await processWelcomeEmails();
      expect(mocks.send).toHaveBeenCalledWith("test@example.com",expect.stringContaining("Welcome"),expect.any(String),"flowdocs-welcome-42",expect.any(String));
      expect(updates[1]).toMatchObject({state:"sent",sentAt:expect.any(Date)});
    }finally{vi.unstubAllEnvs()}
  });
  it("reschedules retryable failures rather than marking sent",async()=>{
    const updates=queuedJob();mocks.send.mockResolvedValue({ok:false,retryable:true});
    try{
      await processWelcomeEmails();
      expect(updates[1]).toMatchObject({state:"queued",nextAt:expect.any(Date)});
    }finally{vi.unstubAllEnvs()}
  });
});
