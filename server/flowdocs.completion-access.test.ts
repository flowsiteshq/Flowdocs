import { beforeEach, describe, expect, it, vi } from "vitest";
import { completionAudience, completionDownloadAvailable, completionEmailLinkAvailable, COMPLETION_LINK_MS, verifiedAccountEmail } from "../shared/completionAccess";
import { completionEmailCopy, sendTransactionalEmail } from "./completionEmails";

describe("completion link and recipient identity rules",()=>{
  it("uses exactly 72 hours from completedAt and fails closed for missing timestamps",()=>{
    const completed=new Date("2026-12-10T00:00:00Z");
    expect(completionDownloadAvailable(completed,completed.getTime()+COMPLETION_LINK_MS-1)).toBe(true);
    expect(completionDownloadAvailable(completed,completed.getTime()+COMPLETION_LINK_MS)).toBe(false);
    expect(completionDownloadAvailable(null)).toBe(false);
    expect(completionDownloadAvailable(completed,completed.getTime()-1)).toBe(false);
    expect(completionDownloadAvailable("invalid")).toBe(false);
  });
  it("includes the download in an automatic receipt even when the queue timestamp precedes completion",()=>{
    const completed=new Date("2026-12-10T00:00:02Z");
    const txStart=new Date("2026-12-10T00:00:00Z");
    expect(completionEmailLinkAvailable(completed,txStart)).toBe(true);
    expect(completionEmailLinkAvailable(completed,new Date(completed.getTime()+COMPLETION_LINK_MS-1))).toBe(true);
    expect(completionEmailLinkAvailable(completed,new Date(completed.getTime()+COMPLETION_LINK_MS))).toBe(false);
    expect(completionEmailLinkAvailable(null,txStart)).toBe(false);
  });
  it("includes every distinct signed recipient and the sender, but never unsigned recipients",()=>{
    const recipients=[{id:1,name:"First",email:" FIRST@example.com ",status:"signed"},{id:2,name:"Second",email:"second@example.com",status:"signed"},{id:3,name:"Pending",email:"pending@example.com",status:"pending"},{id:4,name:"Duplicate",email:"first@example.com",status:"signed"}];
    expect(completionAudience(recipients,{name:"Owner",email:"first@example.com"})).toEqual([{name:"First",email:"first@example.com",recipientId:1},{name:"Second",email:"second@example.com",recipientId:2}]);
    expect(completionAudience(recipients,{name:"Owner",email:"owner@example.com"})).toHaveLength(3);
  });
  it("trusts the verified Google identity rather than unverified profile or owner-password emails",()=>{
    expect(verifiedAccountEmail({email:"FIRST@example.com",loginMethod:"google",openId:"google:abc"})).toBe("first@example.com");
    expect(verifiedAccountEmail({email:"first@example.com",loginMethod:"password",openId:"owner"})).toBeNull();
    expect(verifiedAccountEmail({email:"first@example.com",loginMethod:"google",openId:"owner"})).toBeNull();
  });
  it("does not promise to expire a downloaded file and keeps retrieval available",()=>{
    const copy=completionEmailCopy("<Agreement>","<Name>","https://myflowdoc.com/completed/token","https://myflowdoc.com/received");
    expect(copy.text).toContain("72 hours from completion");
    expect(copy.html).toContain("&lt;Agreement&gt;");
    expect(copy.html).not.toContain("<Agreement>");
    expect(copy.text).toContain("retrieve your copy for free");
    expect(completionEmailCopy("Test","Person",null,"https://myflowdoc.com/received").text).not.toContain("Download your completed agreement");
  });
});

describe("transactional email reliability",()=>{
  beforeEach(()=>{vi.stubEnv("RESEND_API_KEY","fake");vi.stubEnv("FLOWDOCS_FROM_EMAIL","flow@example.com");vi.stubEnv("FLOWDOCS_PUBLIC_URL","https://myflowdoc.com");});
  it("uses provider idempotency, avoids exposing other addresses and retries only transient failures",async()=>{
    const original=globalThis.fetch;
    const fetch=vi.fn().mockResolvedValueOnce({ok:false,status:429}).mockResolvedValueOnce({ok:false,status:422}).mockResolvedValueOnce({ok:true,status:200});
    vi.stubGlobal("fetch",fetch);
    try{
      expect(await sendTransactionalEmail("first@example.com","Subject","Body","same-id")).toEqual({ok:false,retryable:true});
      expect(await sendTransactionalEmail("first@example.com","Subject","Body","same-id")).toEqual({ok:false,retryable:false});
      expect(await sendTransactionalEmail("first@example.com","Subject","Body","same-id")).toEqual({ok:true,retryable:false});
      expect(fetch.mock.calls[0][1].headers["Idempotency-Key"]).toBe("same-id");
      expect(JSON.parse(fetch.mock.calls[0][1].body).to).toEqual(["first@example.com"]);
    }finally{vi.stubGlobal("fetch",original);vi.unstubAllEnvs();}
  });
});
