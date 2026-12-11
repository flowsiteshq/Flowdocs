import { describe, expect, it } from "vitest";
import { adminRouter, feedbackRouter } from "./admin";
import type { TrpcContext } from "./_core/context";
const context=(role:"user"|"admin"|null):TrpcContext=>({req:{} as TrpcContext["req"],res:{} as TrpcContext["res"],user:role?{id:1,openId:"test",name:"Test",email:"test@example.com",loginMethod:"google",role,createdAt:new Date(),updatedAt:new Date(),lastSignedIn:new Date()}:null});
describe("platform admin authorization",()=>{
 for(const role of [null,"user"] as const){
  it("blocks all admin actions for "+role,async()=>{
   const caller=adminRouter.createCaller(context(role));
   await expect(caller.customers({search:"",page:0})).rejects.toMatchObject({code:"FORBIDDEN"});
   await expect(caller.detail({id:1})).rejects.toMatchObject({code:"FORBIDDEN"});
   await expect(caller.note({id:1,message:"Note"})).rejects.toMatchObject({code:"FORBIDDEN"});
   await expect(caller.email({id:1,subject:"Hello",message:"Message"})).rejects.toMatchObject({code:"FORBIDDEN"});
  });
 }
 it("requires authentication for customer feedback",async()=>{
  await expect(feedbackRouter.createCaller(context(null)).submit({category:"general",message:"Feedback"})).rejects.toMatchObject({code:"UNAUTHORIZED"});
 });
 it("validates customer feedback rating",async()=>{
  await expect(feedbackRouter.createCaller(context("user")).submit({category:"general",message:"Feedback",rating:6})).rejects.toMatchObject({code:"BAD_REQUEST"});
 });
});
