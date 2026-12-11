import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks=vi.hoisted(()=>({getSigningRequest:vi.fn(),getDb:vi.fn(),authenticateRequest:vi.fn(),storageRead:vi.fn(),storageConfigured:vi.fn()}));
vi.mock("./db",()=>({getDb:mocks.getDb,getSigningRequest:mocks.getSigningRequest}));
vi.mock("./_core/sdk",()=>({sdk:{authenticateRequest:mocks.authenticateRequest}}));
vi.mock("./storage",()=>({storageConfigured:mocks.storageConfigured,storageRead:mocks.storageRead}));
import { createReceivedSession, readReceivedSession, registerReceivedDocuments } from "./receivedDocuments";

let server:Server|undefined;
let base="";
beforeEach(async()=>{
  vi.resetAllMocks();
  vi.stubEnv("JWT_SECRET","test-secret-not-for-production-long-enough");
  const app=express();app.use(express.json());registerReceivedDocuments(app);
  server=app.listen(0);await new Promise<void>(resolve=>server!.once("listening",resolve));
  base="http://127.0.0.1:"+(server.address() as AddressInfo).port;
  mocks.storageConfigured.mockReturnValue(true);
  mocks.storageRead.mockResolvedValue(Buffer.from("%PDF-1.7 signed"));
});
afterEach(async()=>{await new Promise<void>(resolve=>server!.close(()=>resolve()));vi.unstubAllEnvs()});
describe("recipient completion PDF",()=>{
  const doc={id:1,title:"Test agreement",status:"completed",completionKey:"signed.pdf",completedAt:new Date()};
  it("rejects expired or unsigned recipient links before reading storage",async()=>{
    mocks.getSigningRequest.mockResolvedValueOnce({document:{...doc,completedAt:new Date(Date.now()-73*3600000)},recipient:{status:"signed"}});
    expect((await fetch(base+"/api/completed/test/pdf")).status).toBe(410);
    mocks.getSigningRequest.mockResolvedValueOnce({document:doc,recipient:{status:"pending"}});
    expect((await fetch(base+"/api/completed/test/pdf")).status).toBe(404);
    expect(mocks.storageRead).not.toHaveBeenCalled();
  });
  it("serves the final PDF using private, no-store headers",async()=>{
    mocks.getSigningRequest.mockResolvedValue({document:doc,recipient:{status:"signed"}});
    const response=await fetch(base+"/api/completed/test/pdf");
    expect(response.status).toBe(200);expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("content-disposition")).toContain("attachment");
    expect(await response.text()).toBe("%PDF-1.7 signed");
    expect(mocks.storageRead).toHaveBeenCalledWith("signed.pdf");
  });
});
describe("verified received document library",()=>{
  function data(rows:unknown[]){
    const chain={from:()=>chain,innerJoin:()=>chain,where:()=>chain,orderBy:()=>Promise.resolve(rows)};
    mocks.getDb.mockResolvedValue({select:()=>chain});
  }
  const row={id:1,title:"Test agreement",completedAt:new Date(),pageCount:2,key:"private.pdf",recipientEmail:"signer@example.com"};
  it("does not list any agreement for an unverified account",async()=>{
    mocks.authenticateRequest.mockResolvedValue({email:"signer@example.com",openId:"owner",loginMethod:"password"});
    expect((await fetch(base+"/api/received/list")).status).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("only returns matching verified-email documents, without storage keys or other signer details",async()=>{
    mocks.authenticateRequest.mockResolvedValue({email:"SIGNER@example.com",openId:"google:1",loginMethod:"google"});
    data([row,{...row,id:2,recipientEmail:"other@example.com"}]);
    const response=await fetch(base+"/api/received/list");expect(response.status).toBe(200);
    const result=await response.json();expect(result.documents).toHaveLength(1);
    expect(result.documents[0]).not.toHaveProperty("key");expect(result.documents[0]).not.toHaveProperty("recipientEmail");
  });
  it("denies another verified email's signed PDF",async()=>{
    mocks.authenticateRequest.mockResolvedValue({email:"other@example.com",openId:"google:Other",loginMethod:"google"});
    data([row]);expect((await fetch(base+"/api/received/1/pdf")).status).toBe(404);
    expect(mocks.storageRead).not.toHaveBeenCalled();
  });
  it("permits a read-only mailbox session only for the verified email",async()=>{
    const token=await createReceivedSession("signer@example.com");
    expect(await readReceivedSession(token)).toBe("signer@example.com");
    expect(await readReceivedSession(token+"tampered")).toBeNull();
    data([row]);
    const response=await fetch(base+"/api/received/1/pdf?mode=guest&download=1",{headers:{cookie:"__Secure-flowdocs-received="+token}});
    expect(response.status).toBe(200);expect(mocks.storageRead).toHaveBeenCalledWith(row.key);
    expect(mocks.authenticateRequest).not.toHaveBeenCalled();
  });
});
