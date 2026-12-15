import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { users, documents, documentStudioDrafts, documentRecipients, documentFields, documentEvents } from "../drizzle/schema";
const fake = vi.hoisted(()=>({rows:new Map<any,any[]>(),pdf:Buffer.alloc(0),detail:null as any}));
vi.mock("./db",()=>({
 getDb: async()=>db,
 getDocumentDetail:async()=>fake.detail,
}));
vi.mock("./storage",()=>({storagePut:async(key:string,bytes:Buffer)=>{fake.pdf=bytes;return {key,url:"https://example.invalid/pdf"}}}));
const db:any={
 select:()=>({from:(table:any)=>({where:()=>Object.assign(Promise.resolve(fake.rows.get(table)||[]),{for:async()=>fake.rows.get(table)||[]})})}),
 transaction:async(fn:any)=>fn(db),
 insert:(table:any)=>({values:async(data:any)=>{const rows=Array.isArray(data)?data:[table===documents?{...data,id:77}:data];fake.rows.set(table,[...(fake.rows.get(table)||[]),...rows]);return [{insertId:77}];}}),
 update:(table:any)=>({set:(data:any)=>({where:async()=>{Object.assign(fake.rows.get(table)![0],data)}})})
};
import {registerFlowSitesAgreements} from "./flowsitesAgreements";
import type {Server} from "node:http";
const secret="synthetic-only-integration-secret-987654321";
let server:Server,origin:string;
const body="Provide a five-page website. Upfront payment $250.00. Both signatures required before work starts.";
const request={reference:"FS-9-"+createHash("sha256").update(body).digest("hex"),title:"FlowSites Service Agreement",body,customerName:"Example Customer",customerEmail:"customer@example.invalid"};
const headers={"Content-Type":"application/json",Authorization:"Bearer "+secret};
beforeAll(async()=>{
 vi.stubEnv("FLOWSITES_AGREEMENT_SECRET",secret);vi.stubEnv("FLOWSITES_AGREEMENT_OWNER_EMAIL","owner@example.invalid");
 vi.stubEnv("FLOWDOCS_PLATFORM_ADMIN_EMAIL","owner@example.invalid");
 fake.rows.set(users,[{id:5,email:"owner@example.invalid",role:"admin"}]);
 const app=express();app.use(express.json());registerFlowSitesAgreements(app);
 await new Promise<void>(resolve=>{server=app.listen(0,"127.0.0.1",()=>resolve());});
 origin="http://127.0.0.1:"+(server.address() as any).port+"/api/integrations/flowsites/";
});
afterAll(()=>{server?.close();vi.unstubAllEnvs()});
describe("FlowDocs service integration HTTP workflow (isolated database/storage)",()=>{
 it("checks private health and rejects unauthenticated calls",async()=>{
  expect((await fetch(origin+"health")).status).toBe(401);
  expect(await (await fetch(origin+"health",{headers})).json()).toEqual({status:"ready"});
 });
 it("supports the configured Google platform administrator when no explicit integration override exists",async()=>{
  vi.stubEnv("FLOWSITES_AGREEMENT_OWNER_EMAIL","");
  expect(await (await fetch(origin+"health",{headers})).json()).toEqual({status:"ready"});
  vi.stubEnv("FLOWSITES_AGREEMENT_OWNER_EMAIL","owner@example.invalid");
 });
 it("imports a real PDF with both signing routes, then reuses its exact draft",async()=>{
  const result=await fetch(origin+"agreement",{method:"POST",headers,body:JSON.stringify(request)});
  expect(result.status).toBe(200);const saved=await result.json();
  expect(saved.documentId).toBe(77);expect(saved.status).toBe("draft");
  const pdf=await PDFDocument.load(fake.pdf);expect(pdf.getPageCount()).toBeGreaterThan(1);
  expect(fake.rows.get(documentRecipients)?.map(r=>r.email)).toEqual(["customer@example.invalid","owner@example.invalid"]);
  expect(fake.rows.get(documentFields)?.filter(f=>f.fieldType==="signature")).toHaveLength(2);
  expect(fake.rows.get(documentEvents)).toHaveLength(1);
  const again=await fetch(origin+"agreement",{method:"POST",headers,body:JSON.stringify(request)});expect(await again.json()).toEqual(saved);
  const verify=async()=>await (await fetch(origin+"verify",{method:"POST",headers,body:JSON.stringify({...request,...saved})})).json();
  fake.detail={document:{...fake.rows.get(documents)![0],id:77,status:"pending"},recipients:[],fields:[]};
  expect(await verify()).toEqual({status:"pending",signed:false});
  fake.detail.document={...fake.detail.document,status:"completed",completedAt:new Date(),completionKey:"signed-test-pdf"};
  fake.detail.recipients=[{id:1,email:"customer@example.invalid",status:"signed",signedAt:new Date()},{id:2,email:"owner@example.invalid",status:"signed",signedAt:new Date()}];
  fake.detail.fields=[{recipientId:1,fieldType:"signature",isRequired:true,value:"Synthetic Customer"},{recipientId:2,fieldType:"signature",isRequired:true,value:"Synthetic Owner"}];
  expect(await verify()).toEqual({status:"completed",signed:true});
  fake.detail.document.fileKey="changed";
  expect(await verify()).toEqual({status:"changed",signed:false});
 });
});
