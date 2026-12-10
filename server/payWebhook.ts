import type Stripe from "stripe";
import express, {type Express} from "express";
import {and,eq} from "drizzle-orm";
import {payRequests,payEvents,documents,payMerchants} from "../drizzle/schema";
import {getDb} from "./db";
import {checkoutMatches,getPayStripe,payConfigured} from "./payStripe";
const paymentTypes=["checkout.session.completed","checkout.session.async_payment_succeeded","checkout.session.async_payment_failed","checkout.session.expired"] as const;
const protectedStatuses=["paid","refunded","partially_refunded","disputed"];
export function nextPayStatus(current:string,event:string,paymentStatus:string){
  if(protectedStatuses.includes(current))return current;
  if(paymentStatus==="paid")return "paid";
  if(event==="checkout.session.async_payment_failed")return "failed";
  if(event==="checkout.session.completed")return current==="failed"?"failed":"processing";
  if(event==="checkout.session.expired")return "unpaid";
  return current;
}
export async function handlePayEvent(event:Stripe.Event){
  // A platform subscription event or live event can never satisfy a sandbox agreement payment.
  if(event.livemode||!event.account||!event.account.startsWith("acct_"))return;
  const accountId=event.account,db=await getDb();
  if(!db)throw new Error("Workspace unavailable");
  const stripe=getPayStripe();
  if((paymentTypes as readonly string[]).includes(event.type)){
    const object=event.data.object as Stripe.Checkout.Session;
    if(object.metadata?.flowdocs!=="agreement-pay-sandbox")return;
    const documentId=Number(object.metadata.document_id);
    if(!Number.isSafeInteger(documentId)||documentId<1)return;
    const session=await stripe.checkout.sessions.retrieve(object.id,{}, {stripeAccount:accountId});
    await db.transaction(async tx=>{
      const [row]=await tx.select().from(payRequests).where(and(eq(payRequests.documentId,documentId),eq(payRequests.stripeAccountId,accountId))).for("update");
      if(!row?.enabled)return;
      // A session may be created just before its ID is committed; retry relevant events.
      if(!row.checkoutSessionId)throw new Error("Checkout not persisted yet");
      if(!checkoutMatches(session,row))return;
      const [doc]=await tx.select({status:documents.status}).from(documents).where(and(eq(documents.id,documentId),eq(documents.ownerId,row.ownerId))).limit(1);
      const [merchant]=await tx.select().from(payMerchants).where(eq(payMerchants.ownerId,row.ownerId)).limit(1);
      if(doc?.status!=="completed"||merchant?.stripeAccountId!==accountId)return;
      const [seen]=await tx.select().from(payEvents).where(eq(payEvents.eventId,event.id)).limit(1);if(seen)return;
      const status=nextPayStatus(row.status,event.type,session.payment_status) as typeof payRequests.$inferSelect.status;
      const pi=typeof session.payment_intent==="string"?session.payment_intent:session.payment_intent?.id??null;
      if(status==="paid"&&!pi)throw new Error("Paid session missing payment intent");
      await tx.update(payRequests).set({status,paymentIntentId:pi??row.paymentIntentId,...(status==="paid"&&!row.paidAt?{paidAt:new Date()}: {})}).where(eq(payRequests.documentId,documentId));
      await tx.insert(payEvents).values({eventId:event.id,documentId,eventType:event.type});
    });
    return;
  }
  if(event.type==="charge.refunded"||event.type==="charge.dispute.created"){
    const obj=event.data.object;
    const piId=typeof obj.payment_intent==="string"?obj.payment_intent:obj.payment_intent?.id;
    if(!piId)return;
    const pi=await stripe.paymentIntents.retrieve(piId,{}, {stripeAccount:accountId});
    if(pi.metadata.flowdocs!=="agreement-pay-sandbox")return;
    const documentId=Number(pi.metadata.document_id);
    if(!Number.isSafeInteger(documentId)||documentId<1)return;
    await db.transaction(async tx=>{
      const [row]=await tx.select().from(payRequests).where(and(eq(payRequests.documentId,documentId),eq(payRequests.stripeAccountId,accountId))).for("update");
      if(!row?.enabled)return;
      if(!row.paymentIntentId)throw new Error("Payment not yet reconciled");
      if(row.paymentIntentId!==piId||pi.livemode||pi.currency!=="usd"||pi.amount!==row.amount)return;
      const [seen]=await tx.select().from(payEvents).where(eq(payEvents.eventId,event.id)).limit(1);if(seen)return;
      const status=event.type==="charge.dispute.created"?"disputed":row.status==="disputed"?"disputed":event.data.object.amount_refunded>=row.amount?"refunded":"partially_refunded";
      // An older partial-refund event must not downgrade a fully refunded payment.
      await tx.update(payRequests).set({status:row.status==="refunded"&&status==="partially_refunded"?"refunded":status}).where(eq(payRequests.documentId,documentId));
      await tx.insert(payEvents).values({eventId:event.id,documentId,eventType:event.type});
    });
  }
}
export function registerPayWebhook(app:Express){
  app.post("/api/stripe/pay-webhook",express.raw({type:"application/json"}),async(req,res)=>{
    if(!payConfigured())return res.status(503).json({error:"Sandbox collection is disabled"});
    const signature=req.headers["stripe-signature"];
    if(typeof signature!=="string")return res.status(400).json({error:"Invalid signature"});
    let event:Stripe.Event;
    try{event=getPayStripe().webhooks.constructEvent(req.body,signature,process.env.FLOWDOCS_PAY_WEBHOOK_SECRET!);}
    catch{return res.status(400).json({error:"Webhook verification failed"})}
    if(event.livemode)return res.status(400).json({error:"Sandbox event required"});
    try{await handlePayEvent(event);return res.json({received:true})}
    catch{console.warn("FlowDocs Pay webhook requires retry",{id:event.id,type:event.type});return res.status(500).json({error:"Payment reconciliation failed"})}
  });
}
