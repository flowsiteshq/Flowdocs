import {describe,it,expect} from "vitest";
import {authorizedFlowSitesRequest,signaturesMatch} from "./flowsitesAgreements";
const secret="test-only-secret-with-32-characters-123";
const req=(authorization:string)=>({get:()=>authorization} as any);
const sample:any={document:{status:"completed",completedAt:new Date(),completionKey:"done",fileKey:"original"},recipients:[{id:1,email:"client@example.com",status:"signed",signedAt:new Date()},{id:2,email:"owner@example.com",status:"signed",signedAt:new Date()}],fields:[{recipientId:1,fieldType:"signature",isRequired:true,value:"Client"},{recipientId:2,fieldType:"signature",isRequired:true,value:"Owner"}]};
describe("FlowSites agreement verification",()=>{
 it("requires configured long bearer secret",()=>{expect(authorizedFlowSitesRequest(req("Bearer "+secret),secret)).toBe(true);expect(authorizedFlowSitesRequest(req("Bearer wrong"),secret)).toBe(false);expect(authorizedFlowSitesRequest(req("Bearer short"),"short")).toBe(false);});
 it("accepts only exact completed document and both signers",()=>{expect(signaturesMatch(sample,["client@example.com","owner@example.com"],"original")).toBe(true);expect(signaturesMatch(sample,["client@example.com","owner@example.com"],"changed")).toBe(false);expect(signaturesMatch(sample,["other@example.com","owner@example.com"],"original")).toBe(false);});
 it("rejects pending and missing signature fields",()=>{expect(signaturesMatch({...sample,document:{...sample.document,status:"pending"}},["client@example.com","owner@example.com"],"original")).toBe(false);expect(signaturesMatch({...sample,fields:sample.fields.slice(0,1)},["client@example.com","owner@example.com"],"original")).toBe(false);});
});
