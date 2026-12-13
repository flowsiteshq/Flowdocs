import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { documents, users, payMerchants, payRequests } from "../drizzle/schema";
import { getDb,getSigningRequest,addRecipients } from "./db";
import { workspaceOwnerProcedure as protectedProcedure,publicProcedure,router } from "./_core/trpc";
import { money,normalizePayerEmail,payItemsSchema,paymentTotal,proposalBody } from "../shared/pay";
import { getPayStripe,payConfigured,payPilot,payOrigin,merchantReady,directCheckoutParams,checkoutMatches } from "./payStripe";
import { studioRouter } from "./studio";

const idInput=z.object({id:z.number().int().positive()});
const terms=z.object({payerEmail:z.string().email().max(320),items:payItemsSchema});
const tokenInput=z.object({token:z.string().min(16).max(64)});
async function dbRequired(){const db=await getDb();if(!db)throw new Error("Workspace unavailable");return db}
function pilotRequired(ownerId:number){if(!payPilot(ownerId))throw new TRPCError({code:"FORBIDDEN",message:"FlowDocs Pay sandbox collection is not enabled for this workspace."})}
async function getPayMerchant(ownerId:number){const db=await dbRequired();return (await db.select().from(payMerchants).where(eq(payMerchants.ownerId,ownerId)).limit(1))[0]}
async function ownedRequest(ownerId:number,id:number){const db=await dbRequired();return (await db.select().from(payRequests).where(and(eq(payRequests.ownerId,ownerId),eq(payRequests.documentId,id))).limit(1))[0]}
async function saveTerms(ownerId:number,id:number,input:z.infer<typeof terms>){
  const db=await dbRequired();const items=payItemsSchema.parse(input.items),amount=paymentTotal(items);
  await db.transaction(async tx=>{
    const [doc]=await tx.select().from(documents).where(and(eq(documents.ownerId,ownerId),eq(documents.id,id))).for("update");
    if(!doc||doc.status!=="draft")throw new TRPCError({code:"BAD_REQUEST",message:"Payment terms can only be changed while a document is a draft."});
    const vals={payerEmail:normalizePayerEmail(input.payerEmail),items,amount,enabled:false,stripeAccountId:null};
    await tx.insert(payRequests).values({documentId:id,ownerId,...vals}).onDuplicateKeyUpdate({set:vals});
  });
  return {amount};
}
export async function assertPaymentReadyForSend(ownerId:number,id:number,recipients:Array<{email:string}>){
  const row=await ownedRequest(ownerId,id);
  if(!row?.enabled)return null;
  pilotRequired(ownerId);
  if(!recipients.some(r=>normalizePayerEmail(r.email)===row.payerEmail))throw new Error("The payment recipient must be one of the document signers.");
  const merchant=await getPayMerchant(ownerId);
  if(!row.stripeAccountId||merchant?.stripeAccountId!==row.stripeAccountId||!await merchantReady(row.stripeAccountId))throw new Error("The Stripe sandbox merchant is not ready to collect payments.");
  return row.stripeAccountId;
}
function safePayment(row: NonNullable<Awaited<ReturnType<typeof ownedRequest>>>) {
  return {enabled:row.enabled,status:row.status,amount:row.amount,currency:row.currency,items:payItemsSchema.parse(row.items),paidAt:row.paidAt};
}
async function payerRequest(token:string){
  const request=await getSigningRequest(token);
  if(!request||!["pending","completed"].includes(request.document.status))return null;
  const payment=await ownedRequest(request.document.ownerId,request.document.id);
  if(!payment?.enabled||normalizePayerEmail(request.recipient.email)!==payment.payerEmail)return null;
  return {request,payment};
}
export const payRouter=router({
  merchant:protectedProcedure.query(async({ctx})=>{
    const row=await getPayMerchant(ctx.user.id);
    const allowed=payPilot(ctx.user.id);
    if(!allowed||!row)return {configured:payConfigured(),allowed,connected:!!row,ready:false,mode:"test" as const};
    try{return {configured:true,allowed:true,connected:true,ready:await merchantReady(row.stripeAccountId),mode:"test" as const}}catch{return {configured:true,allowed:true,connected:true,ready:false,mode:"test" as const}}
  }),
  onboarding:protectedProcedure.mutation(async({ctx})=>{
    const id=ctx.user.id;pilotRequired(id);
    const db=await dbRequired(),stripe=getPayStripe(),origin=payOrigin();
    let stage="create-account";
    try {
    const accountId=await db.transaction(async tx=>{
      const [user]=await tx.select({id:users.id}).from(users).where(eq(users.id,id)).for("update");
      if(!user)throw new Error("Workspace unavailable");
      const [saved]=await tx.select().from(payMerchants).where(eq(payMerchants.ownerId,id)).limit(1);
      if(saved)return saved.stripeAccountId;
      const account=await stripe.v2.core.accounts.create({dashboard:"full",identity:{country:"us"},contact_email:ctx.user.email??undefined,display_name:ctx.user.name?.slice(0,100)??"FlowDocs merchant",defaults:{currency:"usd",responsibilities:{fees_collector:"stripe",losses_collector:"stripe"}},configuration:{merchant:{capabilities:{card_payments:{requested:true}}}},metadata:{flowdocs_owner:String(id),flowdocs:"agreement-pay-sandbox"}},{idempotencyKey:"flowdocs-pay-sandbox-merchant-"+id});
      await tx.insert(payMerchants).values({ownerId:id,stripeAccountId:account.id,mode:"test"});
      return account.id;
    });
    stage="create-account-link";
    const link=await stripe.v2.core.accountLinks.create({account:accountId,use_case:{type:"account_onboarding",account_onboarding:{configurations:["merchant"],refresh_url:origin+"/pay?onboarding=refresh",return_url:origin+"/pay?onboarding=return"}}});
    return {url:link.url};
    } catch (error) {
      const e=error as {type?:string;code?:string;param?:string;statusCode?:number;requestId?:string;message?:string};
      const requiredPermission=e?.message?.match(/\(([a-zA-Z0-9_]{3,80})\) permissions/i)?.[1];
      console.warn("[FlowDocs Pay onboarding]", {stage,type:e?.type,code:e?.code,param:e?.param,statusCode:e?.statusCode,requestId:e?.requestId,requiredPermission});
      throw error;
    }
  }),
  list:protectedProcedure.query(async({ctx})=>{
    const db=await dbRequired();
    const rows=await db.select({payment:payRequests,title:documents.title,documentStatus:documents.status}).from(payRequests).innerJoin(documents,and(eq(documents.id,payRequests.documentId),eq(documents.ownerId,payRequests.ownerId))).where(eq(payRequests.ownerId,ctx.user.id)).orderBy(desc(payRequests.updatedAt)).limit(100);
    return rows.map(({payment,title,documentStatus})=>({id:payment.documentId,title,documentStatus,payerEmail:payment.payerEmail,...safePayment(payment)}));
  }),
  detail:protectedProcedure.input(idInput).query(async({ctx,input})=>{
    const db=await dbRequired();const [doc]=await db.select({status:documents.status}).from(documents).where(and(eq(documents.id,input.id),eq(documents.ownerId,ctx.user.id))).limit(1);
    if(!doc)throw new TRPCError({code:"NOT_FOUND"});
    const row=await ownedRequest(ctx.user.id,input.id);
    return row?{...safePayment(row),payerEmail:row.payerEmail,documentStatus:doc.status}:null;
  }),
  createProposal:protectedProcedure.input(terms.extend({title:z.string().trim().min(1).max(180),payerName:z.string().trim().min(1).max(180),notes:z.string().trim().max(12000)})).mutation(async({ctx,input})=>{
    const body=proposalBody(input.items,input.notes,input.payerName);
    const created=await studioRouter.createCaller(ctx).save({title:input.title,body});
    await saveTerms(ctx.user.id,created.id,input);
    await addRecipients(ctx.user.id,created.id,[{name:input.payerName,email:normalizePayerEmail(input.payerEmail),signingOrder:1}]);
    return {id:created.id,total:paymentTotal(input.items)};
  }),
  saveTerms:protectedProcedure.input(idInput.merge(terms)).mutation(({ctx,input})=>saveTerms(ctx.user.id,input.id,input)),
  enable:protectedProcedure.input(idInput.extend({enabled:z.boolean()})).mutation(async({ctx,input})=>{
    const owner=ctx.user.id,db=await dbRequired();
    let accountId:string|null=null;
    if(input.enabled){
      pilotRequired(owner);const merchant=await getPayMerchant(owner);
      if(!merchant||!await merchantReady(merchant.stripeAccountId))throw new Error("Finish test merchant onboarding first.");
      accountId=merchant.stripeAccountId;
    }
    await db.transaction(async tx=>{
      const [doc]=await tx.select().from(documents).where(and(eq(documents.id,input.id),eq(documents.ownerId,owner))).for("update");
      if(!doc||doc.status!=="draft")throw new Error("Only draft documents may enable payment collection.");
      const [row]=await tx.select().from(payRequests).where(and(eq(payRequests.documentId,input.id),eq(payRequests.ownerId,owner))).for("update");
      if(!row)throw new Error("Save payment terms first.");
      if(input.enabled&&row.amount<50)throw new Error("Test checkout requires at least $0.50 USD.");
      await tx.update(payRequests).set({enabled:input.enabled,stripeAccountId:accountId}).where(and(eq(payRequests.documentId,input.id),eq(payRequests.ownerId,owner)));
    });return {enabled:input.enabled};
  }),
  signerStatus:publicProcedure.input(tokenInput).query(async({input})=>{
    const found=await payerRequest(input.token);
    if(!found)return null;
    return {...safePayment(found.payment),available:payPilot(found.payment.ownerId)&&found.request.document.status==="completed"&&found.request.recipient.status==="signed",mode:"test" as const};
  }),
  checkout:publicProcedure.input(tokenInput).mutation(async({input})=>{
    const first=await payerRequest(input.token);
    if(!first||first.request.document.status!=="completed"||first.request.recipient.status!=="signed")throw new Error("Payment becomes available after all recipients have signed.");
    const {documentId,ownerId}=first.payment;pilotRequired(ownerId);
    const db=await dbRequired(),stripe=getPayStripe();
    return db.transaction(async tx=>{
      const [doc]=await tx.select().from(documents).where(and(eq(documents.id,documentId),eq(documents.ownerId,ownerId))).for("update");
      const [row]=await tx.select().from(payRequests).where(and(eq(payRequests.documentId,documentId),eq(payRequests.ownerId,ownerId))).for("update");
      if(doc?.status!=="completed"||!row?.enabled||row.payerEmail!==normalizePayerEmail(first.request.recipient.email)||!row.stripeAccountId)throw new Error("Payment is unavailable.");
      if(!["unpaid","failed","processing"].includes(row.status))throw new Error("This payment request has already been processed.");
      const merchant=await getPayMerchant(ownerId);
      if(merchant?.stripeAccountId!==row.stripeAccountId||!await merchantReady(row.stripeAccountId))throw new Error("Merchant is not ready for payments.");
      const opts={stripeAccount:row.stripeAccountId};
      if(row.checkoutSessionId){
        const existing=await stripe.checkout.sessions.retrieve(row.checkoutSessionId,{},opts);
        if(!checkoutMatches(existing,row))throw new Error("Payment session requires review.");
        if(existing.payment_status==="paid")throw new Error("Payment is being verified. Do not pay again.");
        if(existing.status==="open"&&existing.url)return {url:existing.url,sessionId:existing.id};
        if(existing.status!=="expired"&&row.status!=="failed")throw new Error("Payment is being verified. Do not pay again.");
      }
      const items=payItemsSchema.parse(row.items);if(paymentTotal(items)!==row.amount||row.amount<50)throw new Error("Payment amount is invalid.");
      const attempt=row.checkoutAttempt+1;
      const session=await stripe.checkout.sessions.create(directCheckoutParams({documentId,amount:row.amount,items,payerEmail:row.payerEmail,origin:payOrigin()}),{...opts,idempotencyKey:"flowdocs-pay-sandbox-"+documentId+"-"+attempt});
      if(session.livemode||!session.url)throw new Error("Sandbox checkout unavailable.");
      await tx.update(payRequests).set({checkoutSessionId:session.id,checkoutAttempt:attempt,status:"unpaid",paymentIntentId:typeof session.payment_intent==="string"?session.payment_intent:null}).where(eq(payRequests.documentId,documentId));
      return {url:session.url,sessionId:session.id};
    });
  }),
});
