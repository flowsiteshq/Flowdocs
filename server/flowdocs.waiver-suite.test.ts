import { PDFDocument } from "pdf-lib";
import { beforeEach,describe,expect,it,vi } from "vitest";
const mocked=vi.hoisted(()=>({getDb:vi.fn(),getBrandKit:vi.fn()}));
vi.mock("./db",()=>({getDb:mocked.getDb}));
vi.mock("./brandKit",()=>({getBrandKit:mocked.getBrandKit}));
import { waiversRouter,waiverRecordDigest } from "./waivers";
import { waiverForms,waiverRecords } from "../drizzle/schema";
import { WAIVER_CONSENT,waiverDates,waiverStatus,publicWaiverSigningInput,waiverFormInput } from "../shared/waivers";
import type {TrpcContext} from "./_core/context";
import { MySqlDialect } from "drizzle-orm/mysql-core";
const token="a".repeat(48);
const identity={id:10,openId:"test",name:"Owner",email:"owner@example.com",role:"user" as const,loginMethod:"google",createdAt:new Date(),updatedAt:new Date(),lastSignedIn:new Date()};
const ctx=(user:TrpcContext["user"]=identity):TrpcContext=>({user,req:{ip:"local-test"} as TrpcContext["req"],res:{setHeader:vi.fn()} as unknown as TrpcContext["res"]});
const form={id:4,ownerId:10,publicToken:token,title:"QA waiver",body:"Nonbinding test text",organization:"Test venue",businessLogo:null,active:true,revision:2,validityDays:365,retentionDays:365,createdAt:new Date(),updatedAt:new Date()};
const signing={token,revision:2,submissionId:"f4d8f71b-8170-4d33-b541-f33712560ea0",participant:"QA Participant",signer:"QA Guardian",email:"qa@example.com",signerType:"guardian" as const,signature:"QA Guardian",consent:true as const,signatureDrawing:[[[0,0],[1,1]]] as [number,number][][]};
beforeEach(()=>vi.resetAllMocks());
describe("waiver lifecycle and evidence",()=>{
 it("computes independent validity and minimum retention, including expiration boundary",()=>{
  const now=new Date("2026-01-01T00:00:00Z");
  const dates=waiverDates(now,30,365);
  expect(dates.expiresAt.toISOString()).toBe("2026-01-31T00:00:00.000Z");
  expect(dates.retainUntil.toISOString()).toBe("2027-01-01T00:00:00.000Z");
  expect(waiverStatus({...dates,voidedAt:null},dates.expiresAt)).toBe("expired");
  expect(waiverStatus({...dates,voidedAt:now},now)).toBe("voided");
  expect(waiverDates(now,730,365).retainUntil).toEqual(waiverDates(now,730,365).expiresAt);
 });
 it("validates consent, names and minimum retention",()=>{
  expect(publicWaiverSigningInput.safeParse(signing).success).toBe(true);
  expect(publicWaiverSigningInput.safeParse({...signing,consent:false}).success).toBe(false);
  expect(publicWaiverSigningInput.safeParse({...signing,signature:"Other"}).success).toBe(false);
  expect(publicWaiverSigningInput.safeParse({...signing,signerType:"self"}).success).toBe(false);
  expect(waiverFormInput.safeParse({...form,retentionDays:364}).success).toBe(false);
 });
 it("requires a signed-in owner for private operations",async()=>{
  const caller=waiversRouter.createCaller(ctx(null));
  await expect(caller.forms()).rejects.toMatchObject({code:"UNAUTHORIZED"});
  await expect(caller.lookup({search:"",status:"all",page:0})).rejects.toMatchObject({code:"UNAUTHORIZED"});
  await expect(caller.record({id:1})).rejects.toMatchObject({code:"UNAUTHORIZED"});
  await expect(caller.pdf({id:1})).rejects.toMatchObject({code:"UNAUTHORIZED"});
  await expect(caller.publish({id:1,active:true,revision:1,reviewed:true})).rejects.toMatchObject({code:"UNAUTHORIZED"});
 });
 it("creates a private draft with owner and reusable random public token",async()=>{
  const values=vi.fn().mockResolvedValue([{insertId:4}]);const insert=vi.fn(()=>({values}));mocked.getDb.mockResolvedValue({insert});
  const result=await waiversRouter.createCaller(ctx()).save({title:form.title,body:form.body,organization:form.organization,validityDays:365,retentionDays:365});
  expect(result).toEqual({id:4,revision:1});expect(insert).toHaveBeenCalledWith(waiverForms);
  expect(values.mock.calls[0][0]).toMatchObject({ownerId:10,publicToken:expect.stringMatching(/^[a-f0-9]{48}$/)});
  expect(values.mock.calls[0][0]).not.toHaveProperty("active");
 });
 it("requires the business's review before publication",async()=>{
  await expect(waiversRouter.createCaller(ctx()).publish({id:4,revision:2,active:true})).rejects.toMatchObject({code:"BAD_REQUEST"});
  expect(mocked.getDb).not.toHaveBeenCalled();
 });
 it("returns only public form contents, not owner identifiers or records",async()=>{
  mocked.getDb.mockResolvedValue({select:()=>({from:()=>({where:async()=>[form]})})});
  const result=await waiversRouter.createCaller(ctx(null)).publicForm({token});
  expect(result).toEqual({title:form.title,body:form.body,organization:form.organization,revision:2,validityDays:365,businessLogo:null,signerPolicy:"either"});
 });
 it("signs a public form and stores immutable version, signature, expiration and hash",async()=>{
  const values=vi.fn().mockResolvedValue([{insertId:9}]);
  const tx={select:vi.fn().mockReturnValueOnce({from:()=>({where:()=>({for:async()=>[form]})})}).mockReturnValueOnce({from:()=>({where:async()=>[]})}),insert:vi.fn(()=>({values}))};
  mocked.getDb.mockResolvedValue({transaction:async(fn:any)=>fn(tx)});
  const result=await waiversRouter.createCaller(ctx(null)).sign(signing);
  expect(result).toEqual({id:9,receipt:token+":"+signing.submissionId});
  expect(tx.insert).toHaveBeenCalledWith(waiverRecords);
  const row=values.mock.calls[0][0];
  expect(row).toMatchObject({ownerId:10,formId:4,revision:2,title:form.title,body:form.body,participant:signing.participant,signer:signing.signer,signature:signing.signature,signatureDrawing:signing.signatureDrawing,consent:WAIVER_CONSENT});
  expect(row.digest).toBe(waiverRecordDigest(row));
  expect(row.digest).not.toBe(waiverRecordDigest({...row,body:"Changed"}));
  expect(row.expiresAt.getTime()-row.signedAt.getTime()).toBe(365*86400000);
 });
 it("rejects stale revision and paused forms without creating records",async()=>{
  for(const f of [{...form,revision:3},{...form,active:false}]){
   const insert=vi.fn(),tx={select:vi.fn().mockReturnValueOnce({from:()=>({where:()=>({for:async()=>[f]})})}).mockReturnValueOnce({from:()=>({where:async()=>[]})}),insert};
   mocked.getDb.mockResolvedValue({transaction:async(fn:any)=>fn(tx)});
   await expect(waiversRouter.createCaller(ctx(null)).sign(signing)).rejects.toMatchObject({code:f.active?"CONFLICT":"NOT_FOUND"});
   expect(insert).not.toHaveBeenCalled();
  }
 });
 it("enforces adult-only and guardian-only signer requirements on the server",async()=>{
  const insert=vi.fn();
  for(const [policy,attempt] of [["self",signing],["guardian",{...signing,signerType:"self",signer:signing.participant,signature:signing.participant}]] as const){
   const tx={select:vi.fn().mockReturnValueOnce({from:()=>({where:()=>({for:async()=>[{...form,signerPolicy:policy}]})})}).mockReturnValueOnce({from:()=>({where:async()=>[]})}),insert};
   mocked.getDb.mockResolvedValue({transaction:async(fn:any)=>fn(tx)});
   await expect(waiversRouter.createCaller(ctx(null)).sign(attempt)).rejects.toMatchObject({code:"BAD_REQUEST"});
  }
  expect(insert).not.toHaveBeenCalled();
 });
 it("returns the existing receipt for a retried submission",async()=>{
  const insert=vi.fn(),tx={select:vi.fn().mockReturnValueOnce({from:()=>({where:()=>({for:async()=>[form]})})}).mockReturnValueOnce({from:()=>({where:async()=>[{id:9,formId:4}]})}),insert};
  mocked.getDb.mockResolvedValue({transaction:async(fn:any)=>fn(tx)});
  expect(await waiversRouter.createCaller(ctx(null)).sign(signing)).toEqual({id:9,receipt:token+":"+signing.submissionId});
  expect(insert).not.toHaveBeenCalled();
 });
 it("scopes private record reads to the authenticated workspace",async()=>{
  const where=vi.fn().mockResolvedValue([]);
  mocked.getDb.mockResolvedValue({select:()=>({from:()=>({where})})});
  await expect(waiversRouter.createCaller(ctx({...identity,id:99})).record({id:9})).rejects.toMatchObject({code:"NOT_FOUND"});
  const compiled=new MySqlDialect().sqlToQuery(where.mock.calls[0][0]);
  expect(compiled.params).toEqual([9,99]);
  expect(compiled.sql).toContain("ownerId");
 });
 it("preserves signed records when editing the form and deactivates old content",async()=>{
  const set=vi.fn(()=>({where:vi.fn().mockResolvedValue([{}])}));
  const tx={select:()=>({from:()=>({where:()=>({for:async()=>[form]})})}),update:vi.fn(()=>({set}))};
  mocked.getDb.mockResolvedValue({transaction:async(fn:any)=>fn(tx)});
  const result=await waiversRouter.createCaller(ctx()).save({id:4,expectedRevision:2,title:form.title,body:"Updated nonbinding test text",organization:form.organization,validityDays:365,retentionDays:365});
  expect(result.revision).toBe(3);expect(tx.update).toHaveBeenCalledWith(waiverForms);expect(set).toHaveBeenCalledWith(expect.objectContaining({revision:3,active:false}));
 });
});

describe("waiver receipt",()=>{
 const signedAt=new Date();
 const row={...form,id:9,formId:4,receiptHash:"hashed",participant:"QA Participant",signer:"QA Guardian",signerType:"guardian",email:"qa@example.com",signature:"QA Guardian",signatureDrawing:signing.signatureDrawing,consent:WAIVER_CONSENT,signedAt,...waiverDates(signedAt,365,365),voidedAt:null,digest:"abc"};
 const receipt=token+":"+signing.submissionId;
 it("creates a signed PDF with a handwritten mark page",async()=>{
  mocked.getDb.mockResolvedValue({select:()=>({from:()=>({where:async()=>[row]})})});
  const result=await waiversRouter.createCaller(ctx()).pdf({id:9});
  const pdf=await PDFDocument.load(Buffer.from(result.base64,"base64"));
  expect(pdf.getPageCount()).toBeGreaterThanOrEqual(2);
 });
 it("exposes the exact signed record for a private receipt link and excludes private internal keys",async()=>{
  mocked.getDb.mockResolvedValue({select:()=>({from:()=>({where:async()=>[row]})})});
  const result=await waiversRouter.createCaller(ctx(null)).receipt({receipt});
  expect(result.body).toBe(form.body);
  expect(result).not.toHaveProperty("receiptHash");expect(result).not.toHaveProperty("ownerId");
 });
 it("refuses public receipt access after 72 hours but retains the owner's record",async()=>{
  const expired={...row,signedAt:new Date(Date.now()-73*3600000)};
  mocked.getDb.mockResolvedValue({select:()=>({from:()=>({where:async()=>[expired]})})});
  await expect(waiversRouter.createCaller(ctx(null)).receipt({receipt})).rejects.toMatchObject({code:"NOT_FOUND"});
  await expect(waiversRouter.createCaller(ctx()).record({id:9})).resolves.toMatchObject({id:9});
 });
});

describe("public business branding",()=>{
 const logo="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAC0lEQVR4nGNgwAUAABoAAbw84EEAAAAASUVORK5CYII=";
 it("stores only the authenticated workspace's chosen logo",async()=>{
  mocked.getBrandKit.mockResolvedValue({logo});
  const values=vi.fn().mockResolvedValue([{insertId:4}]);
  mocked.getDb.mockResolvedValue({insert:()=>({values})});
  await waiversRouter.createCaller(ctx()).save({title:form.title,body:form.body,organization:form.organization,validityDays:365,retentionDays:365,useBusinessLogo:true});
  expect(mocked.getBrandKit).toHaveBeenCalledWith(10);
  expect(values).toHaveBeenCalledWith(expect.objectContaining({businessLogo:logo,ownerId:10}));
 });
 it("does not fetch or publish a brand kit unless requested",async()=>{
  const values=vi.fn().mockResolvedValue([{insertId:4}]);
  mocked.getDb.mockResolvedValue({insert:()=>({values})});
  await waiversRouter.createCaller(ctx()).save({title:form.title,body:form.body,organization:form.organization,validityDays:365,retentionDays:365});
  expect(mocked.getBrandKit).not.toHaveBeenCalled();
  expect(values).toHaveBeenCalledWith(expect.objectContaining({businessLogo:null}));
 });
 it("rejects choosing an unavailable logo",async()=>{
  mocked.getBrandKit.mockResolvedValue({logo:null});
  const insert=vi.fn();mocked.getDb.mockResolvedValue({insert});
  await expect(waiversRouter.createCaller(ctx()).save({title:form.title,body:form.body,organization:form.organization,validityDays:365,retentionDays:365,useBusinessLogo:true})).rejects.toMatchObject({code:"BAD_REQUEST"});
  expect(insert).not.toHaveBeenCalled();
 });
 it("exposes only the selected logo in the public view and preserves it with the signature",async()=>{
  const branded={...form,businessLogo:logo};
  mocked.getDb.mockResolvedValue({select:()=>({from:()=>({where:async()=>[branded]})})});
  const result=await waiversRouter.createCaller(ctx(null)).publicForm({token});
  expect(result.businessLogo).toBe(logo);expect(result).not.toHaveProperty("ownerId");
  const values=vi.fn().mockResolvedValue([{insertId:9}]);
  const tx={select:vi.fn().mockReturnValueOnce({from:()=>({where:()=>({for:async()=>[branded]})})}).mockReturnValueOnce({from:()=>({where:async()=>[]})}),insert:vi.fn(()=>({values}))};
  mocked.getDb.mockResolvedValue({transaction:async(fn:any)=>fn(tx)});
  await waiversRouter.createCaller(ctx(null)).sign(signing);
  const record=values.mock.calls[0][0];expect(record.businessLogo).toBe(logo);
  expect(record.digest).not.toBe(waiverRecordDigest({...record,businessLogo:null}));
  mocked.getDb.mockResolvedValue({select:()=>({from:()=>({where:async()=>[{...record,id:9,voidedAt:null}]})})});
  const pdf=await waiversRouter.createCaller(ctx()).pdf({id:9});
  expect((await PDFDocument.load(Buffer.from(pdf.base64,"base64"))).getPageCount()).toBeGreaterThanOrEqual(2);
 });
});
