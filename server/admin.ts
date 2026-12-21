import { z } from "zod";
import { count, desc, eq, sql, like, or } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { adminProcedure, protectedProcedure, router } from "./_core/trpc";
import { users, subscriptions, documents, workspacePreferences, customerFeedback, adminActivity } from "../drizzle/schema";
import { getDb } from "./db";
import { getSubscriptionCheckoutStatus } from "./stripe";

async function database() {
  const db = await getDb();
  if (!db) throw new TRPCError({code:"SERVICE_UNAVAILABLE",message:"Database unavailable"});
  return db;
}
const customerId = z.object({id:z.number().int().positive()});
export const feedbackRouter = router({
  submit: protectedProcedure.input(z.object({category:z.enum(["bug","feature","general"]),rating:z.number().int().min(1).max(5).optional(),message:z.string().trim().min(5).max(4000)})).mutation(async ({ctx,input})=>{
    const db=await database();
    await db.insert(customerFeedback).values({userId:ctx.user.id,...input});
    return {success:true};
  }),
});
export const adminRouter = router({
  customers: adminProcedure.input(z.object({search:z.string().trim().max(120).default(""),page:z.number().int().min(0).max(100000).default(0)})).query(async ({input})=>{
    const db=await database();
    const filter=input.search?or(like(users.name,"%"+input.search+"%"),like(users.email,"%"+input.search+"%")):undefined;
    const [total]=await db.select({count:count()}).from(users);
    const [matches]=await db.select({count:count()}).from(users).where(filter);
    const rows=await db.select({id:users.id,name:users.name,email:users.email,role:users.role,createdAt:users.createdAt,lastSignedIn:users.lastSignedIn,organization:workspacePreferences.organizationName,session:subscriptions.checkoutSessionId}).from(users).leftJoin(workspacePreferences,eq(users.id,workspacePreferences.userId)).leftJoin(subscriptions,eq(users.id,subscriptions.userId)).where(filter).orderBy(desc(users.createdAt),desc(users.id)).limit(25).offset(input.page*25);
    const customers=await Promise.all(rows.map(async ({session,...row})=>{
      const billing= session ? await getSubscriptionCheckoutStatus({sessionId:session,userId:row.id}).then(s=>({plan:s.planId,status:s.subscriptionStatus,active:s.active,renewalAt:s.renewalAt,cancelAtPeriodEnd:s.cancelAtPeriodEnd})).catch(()=>({plan:null,status:"unavailable",active:false,renewalAt:null,cancelAtPeriodEnd:false})) : {plan:null,status:"free",active:false,renewalAt:null,cancelAtPeriodEnd:false};
      return {...row,billing};
    }));
    return {total:total.count,matches:matches.count,customers};
  }),
  detail: adminProcedure.input(customerId).query(async ({input})=>{
    const db=await database();
    const [customer]=await db.select({id:users.id,name:users.name,email:users.email}).from(users).where(eq(users.id,input.id));
    if(!customer)throw new TRPCError({code:"NOT_FOUND"});
    const [usage]=await db.select({created:count(),drafts:sql<number>`coalesce(sum(case when ${documents.status} = 'draft' then 1 else 0 end),0)`,waiting:sql<number>`coalesce(sum(case when ${documents.status} = 'pending' then 1 else 0 end),0)`,completed:sql<number>`coalesce(sum(case when ${documents.status} = 'completed' then 1 else 0 end),0)`}).from(documents).where(eq(documents.ownerId,input.id));
    const feedback=await db.select().from(customerFeedback).where(eq(customerFeedback.userId,input.id)).orderBy(desc(customerFeedback.createdAt)).limit(100);
    const activity=await db.select().from(adminActivity).where(eq(adminActivity.customerId,input.id)).orderBy(desc(adminActivity.createdAt)).limit(100);
    return {customer,usage,feedback,activity};
  }),
  note: adminProcedure.input(customerId.extend({message:z.string().trim().min(1).max(4000)})).mutation(async ({ctx,input})=>{
    const db=await database();
    const [customer]=await db.select({id:users.id}).from(users).where(eq(users.id,input.id));
    if(!customer)throw new TRPCError({code:"NOT_FOUND"});
    await db.insert(adminActivity).values({adminId:ctx.user.id,customerId:input.id,action:"note",detail:input.message});
    return {success:true};
  }),
  email: adminProcedure.input(customerId.extend({subject:z.string().trim().min(1).max(160).regex(/^[^\r\n]+$/),message:z.string().trim().min(1).max(10000)})).mutation(async ({ctx,input})=>{
    const db=await database();
    const [customer]=await db.select({email:users.email}).from(users).where(eq(users.id,input.id));
    if(!customer?.email || !z.string().email().safeParse(customer.email).success)throw new TRPCError({code:"BAD_REQUEST",message:"Customer has no valid email"});
    const key=process.env.RESEND_API_KEY,from=process.env.FLOWDOCS_FROM_EMAIL;
    if(!key||!from)throw new TRPCError({code:"PRECONDITION_FAILED",message:"Email is not configured"});
    await db.insert(adminActivity).values({adminId:ctx.user.id,customerId:input.id,action:"email_attempt",detail:input.subject});
    let accepted=false;
    try{
      const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({from,to:[customer.email],subject:input.subject,text:input.message}),signal:AbortSignal.timeout(10000)});
      accepted=response.ok;
    }catch{}
    await db.insert(adminActivity).values({adminId:ctx.user.id,customerId:input.id,action:accepted?"email_accepted":"email_unconfirmed",detail:input.subject});
    if(!accepted)throw new TRPCError({code:"BAD_GATEWAY",message:"Email delivery was not confirmed; check Resend before retrying"});
    return {success:true};
  }),
});
