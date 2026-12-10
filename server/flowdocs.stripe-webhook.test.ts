import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import express from "express";
import Stripe from "stripe";
import type {Server} from "node:http";
import type {AddressInfo} from "node:net";
const mocks=vi.hoisted(()=>({remember:vi.fn(),record:vi.fn()}));
vi.mock("./subscriptions",()=>({rememberSubscription:mocks.remember,recordBillingEvent:mocks.record}));
import {registerStripeWebhook} from "./stripe";
let server:Server;
let endpoint:string;
const secret="whsec_synthetic_test";
beforeEach(async()=>{
 vi.resetAllMocks();vi.stubEnv("STRIPE_SECRET_KEY","sk_test_placeholder");vi.stubEnv("STRIPE_WEBHOOK_SECRET",secret);vi.stubEnv("FLOWDOCS_BILLING_MODE","test");
 const app=express();registerStripeWebhook(app);server=app.listen(0);await new Promise<void>(r=>server.once("listening",()=>r()));endpoint="http://127.0.0.1:"+(server.address() as AddressInfo).port+"/api/stripe/webhook";
});
afterEach(async()=>{vi.unstubAllEnvs();await new Promise<void>(r=>server.close(()=>r()));});
async function post(type:string,object:unknown,signed=true,live=false){
 const payload=JSON.stringify({id:"evt_test",type,created:1796832000,livemode:live,data:{object}});
 const header=Stripe.webhooks.generateTestHeaderString({payload,secret:signed?secret:"whsec_invalid"});
 return fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","stripe-signature":header},body:payload});
}
describe("Stripe signed webhooks",()=>{
 it("rejects unverified and wrong-mode events",async()=>{
  expect((await post("invoice.paid",{},false)).status).toBe(400);
  expect((await post("invoice.paid",{},true,true)).status).toBe(400);
  expect(mocks.record).not.toHaveBeenCalled();
 });
 it("records verified lifecycle events",async()=>{
  expect((await post("customer.subscription.updated",{id:"sub_test"})).status).toBe(200);
  expect(mocks.record).toHaveBeenCalledWith("evt_test","customer.subscription.updated","sub_test",1796832000,false);
 });
 it("fulfills paid checkout events and not unpaid completed sessions",async()=>{
  mocks.remember.mockResolvedValue({subscriptionId:"sub_test"});
  const session={id:"cs_test",client_reference_id:"42",mode:"subscription",metadata:{flowdocs:"plans-v3"}};
  expect((await post("checkout.session.completed",{...session,payment_status:"unpaid"})).status).toBe(200);
  expect(mocks.remember).not.toHaveBeenCalled();
  expect((await post("checkout.session.async_payment_succeeded",{...session,payment_status:"paid"})).status).toBe(200);
  expect(mocks.remember).toHaveBeenCalledWith(42,"cs_test");
 });
 it("requests a retry if a verified event cannot be recorded",async()=>{
  mocks.record.mockRejectedValue(new Error("synthetic DB failure"));
  expect((await post("customer.subscription.deleted",{id:"sub_test"})).status).toBe(500);
 });
});
