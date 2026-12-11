import type { Express, Request, Response } from "express";
import express from "express";
import Stripe from "stripe";
import { FLOWDOCS_PLANS, PLAN_IDS, isPlanId } from "../shared/plans";
import type { PlanId } from "../shared/plans";

const PRICE_ENV = {starter:"STRIPE_PRICE_STARTER",professional:"STRIPE_PRICE_PROFESSIONAL",business:"STRIPE_PRICE_BUSINESS"} as const;
export const FLOWDOCS_STRIPE_EVENTS = ["checkout.session.completed","checkout.session.async_payment_succeeded","customer.subscription.created","customer.subscription.updated","customer.subscription.deleted","invoice.paid","invoice.payment_failed","charge.dispute.created","charge.refunded","radar.early_fraud_warning.created"] as const;
const checkoutMarkers=["professional-v1","plans-v2","plans-v3"];
const configuredPrice = (plan:PlanId) => process.env[PRICE_ENV[plan]]?.trim();
export function billingConfigured() {
  const key=process.env.STRIPE_SECRET_KEY, mode=process.env.FLOWDOCS_BILLING_MODE;
  return !!key && (mode==="test"||mode==="live") && (key.startsWith("sk_"+mode+"_") || key.startsWith("rk_"+mode+"_"));
}
export function checkoutConfigured() {
  const ids=PLAN_IDS.map(configuredPrice);
  return billingConfigured() && ids.every(id=>!!id&&id.startsWith("price_")) && new Set(ids).size===PLAN_IDS.length && !!process.env.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_");
}
// Never expose test-mode checkout to public users on the real production deployment.
export function publicBillingEnabled() {
 return checkoutConfigured() && process.env.FLOWDOCS_BILLING_MODE==="live";
}
function getStripe() {
  if(!billingConfigured()) throw new Error("Stripe billing is not enabled for this environment");
  return new Stripe(process.env.STRIPE_SECRET_KEY!);
}

function safeOrigin(origin: string | undefined) {
  const allowed = [process.env.FLOWDOCS_PUBLIC_URL, process.env.RAILWAY_PUBLIC_DOMAIN ? "https://" + process.env.RAILWAY_PUBLIC_DOMAIN : undefined].filter(Boolean);
  for (const candidate of allowed) {
    if (candidate && origin === new URL(candidate).origin) return origin;
  }
  if (allowed[0]) return new URL(allowed[0]).origin;
  return process.env.NODE_ENV === "production" ? (() => { throw new Error("Public URL is not configured"); })() : "http://localhost:3000";
}

export function isActiveSubscriptionStatus(paymentStatus: string, subscriptionStatus: string | undefined) {
  return paymentStatus === "paid" && (subscriptionStatus === "active" || subscriptionStatus === "trialing");
}

export function checkoutReturnUrls(origin: string, documentId?: number, planId?: PlanId) {
  const documentParam = documentId ? `&document=${documentId}` : "";
  const cancelQuery = new URLSearchParams({ checkout: "cancelled" });
  if (documentId) cancelQuery.set("document", String(documentId));
  if (planId) cancelQuery.set("plan", planId);
  return { successUrl: `${origin}/subscription/success?session_id={CHECKOUT_SESSION_ID}${documentParam}`, cancelUrl: `${origin}/upgrade?${cancelQuery.toString()}` };
}

export async function createFlowdocsCheckout(input: { userId: number; email?: string | null; name?: string | null; origin?: string; documentId?: number; planId?: PlanId }) {
  const stripe = getStripe();
  if(!checkoutConfigured()) throw new Error("Stripe plans or webhook are not configured");
  const origin = safeOrigin(input.origin);
  const plan = FLOWDOCS_PLANS[input.planId ?? "professional"];
  const urls = checkoutReturnUrls(origin, input.documentId, plan.id);
  const priceId=configuredPrice(plan.id)!;
  const price=await stripe.prices.retrieve(priceId);
  if(!price.active || price.livemode!==(process.env.FLOWDOCS_BILLING_MODE==="live") || price.currency!=="usd" || price.unit_amount!==plan.price*100 || price.recurring?.interval!=="month" || price.recurring.interval_count!==1 || price.recurring.usage_type!=="licensed"){
    throw new Error("Selected subscription price is not correctly configured");
  }
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    integration_identifier: "flowdocs-checkout-rkqvjwpa",
    line_items: [{price:priceId,quantity:1}],
    customer_email: input.email ?? undefined,
    client_reference_id: String(input.userId),
    metadata: {
      flowdocs: "plans-v3",
      plan_id: plan.id,
      user_id: String(input.userId),
      document_id: input.documentId ? String(input.documentId) : "",
    },
    subscription_data: { metadata: { flowdocs: "plans-v3", plan_id: plan.id, user_id: String(input.userId) } },
    success_url: urls.successUrl,
    cancel_url: urls.cancelUrl,
  });
  if (!session.url) throw new Error("Stripe did not return a checkout URL");
  return { url: session.url };
}

export async function getSubscriptionCheckoutStatus(input: { sessionId: string; userId: number }) {
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(input.sessionId, { expand: ["subscription"] });
  if (session.mode !== "subscription" || !checkoutMarkers.includes(session.metadata?.flowdocs ?? "") || session.client_reference_id !== String(input.userId) || session.metadata?.user_id !== String(input.userId)) {
    throw new Error("This checkout session does not belong to the current workspace member");
  }
  const subscription = typeof session.subscription === "object" ? session.subscription : null;
  const item = subscription?.items?.data[0];
  const currentPlan = item ? PLAN_IDS.find(id=>configuredPrice(id)===item.price.id) : undefined;
  const legacy = !currentPlan && session.metadata?.flowdocs === "professional-v1";
  const candidate = currentPlan ?? (legacy ? "professional" : session.metadata?.flowdocs==="plans-v2"?session.metadata?.plan_id:null);
  const planId = isPlanId(candidate) ? candidate : null;
  const priceMatches = !!planId && !!item && subscription?.items.data.length === 1 && item.quantity === 1 && item.price.currency === "usd" && item.price.recurring?.interval === "month" && item.price.recurring.interval_count === 1 && item.price.unit_amount === (legacy ? 1200 : FLOWDOCS_PLANS[planId].price * 100);
  const active = priceMatches && isActiveSubscriptionStatus(session.payment_status, subscription?.status);

  return { active, planId, legacy, renewalAt: item?.current_period_end ? new Date(item.current_period_end * 1000) : null, cancelAtPeriodEnd: subscription?.cancel_at_period_end ?? false, paymentStatus: session.payment_status, subscriptionStatus: subscription?.status ?? "incomplete", customerId: typeof session.customer === "string" ? session.customer : session.customer?.id ?? null, subscriptionId: subscription?.id ?? null };
}

export async function createBillingPortal(customerId: string, origin?: string) {
  const session = await getStripe().billingPortal.sessions.create({ customer: customerId, ...(process.env.STRIPE_PORTAL_CONFIGURATION?{configuration:process.env.STRIPE_PORTAL_CONFIGURATION}:{}), return_url: safeOrigin(origin) + "/billing" });
  return { url: session.url };
}

function objectId(value:string|{id:string}|null|undefined) {return typeof value==="string"?value:value?.id??null;}
function invoiceSubscription(invoice:Stripe.Invoice) {
  return objectId(invoice.parent?.subscription_details?.subscription);
}
async function subscriptionIdsForPayment(stripe:Stripe, paymentIntent:string|null) {
  if(!paymentIntent)return [];
  const ids=new Set<string>();
  for await(const payment of stripe.invoicePayments.list({payment:{type:"payment_intent",payment_intent:paymentIntent}})){
    const invoice=await stripe.invoices.retrieve(objectId(payment.invoice)!);
    const id=invoiceSubscription(invoice);if(id)ids.add(id);
  }
  return Array.from(ids);
}
// Log only bounded diagnostic categories; Stripe errors can contain sensitive request details.
export function billingFailureDetails(error: unknown) {
  const e = error as { type?: unknown; code?: unknown; statusCode?: unknown; message?: unknown; cause?: { code?: unknown } };
  const known = ["plan_read", "checkout_session_read", "checkout_session_write", "subscription_read", "invoice_read", "charge_read", "customer_read", "product_read", "customer_portal_session_write"];
  const message = typeof e?.message === "string" ? e.message : "";
  const safe = (value: unknown) => typeof value === "string" && /^[A-Za-z0-9_]{1,80}$/.test(value) ? value : undefined;
  return { type: safe(e?.type), code: safe(e?.code) ?? safe(e?.cause?.code), status: typeof e?.statusCode === "number" ? e.statusCode : undefined, missingPermission: known.find(permission => message.includes(permission)) };
}

export function registerStripeWebhook(app: Express) {
  app.post("/api/stripe/webhook", express.raw({ type: "application/json" }), async (req: Request, res: Response) => {
    let event:Stripe.Event;
    try {
      const signature = req.headers["stripe-signature"];
      const secret = process.env.STRIPE_WEBHOOK_SECRET;
      if (typeof signature !== "string" || !secret) return res.status(400).json({ error: "Missing Stripe webhook signature or secret" });
      event=getStripe().webhooks.constructEvent(req.body, signature, secret);
      if(event.livemode!==(process.env.FLOWDOCS_BILLING_MODE==="live"))return res.status(400).json({error:"Stripe environment mismatch"});
    } catch {return res.status(400).json({error:"Webhook verification failed"});}
    try {
      const {rememberSubscription,recordBillingEvent}=await import("./subscriptions");
      let subscriptionIds:string[]=[];
      let needsReview=false;
      switch(event.type){
        case "checkout.session.completed":case "checkout.session.async_payment_succeeded":{
          const session=event.data.object;
          const userId=Number(session.client_reference_id);
          if(session.payment_status==="paid"&&Number.isSafeInteger(userId)&&userId>0&&session.mode==="subscription"&&checkoutMarkers.includes(session.metadata?.flowdocs??"")){
            const verified=await rememberSubscription(userId,session.id);
            if(verified.subscriptionId)subscriptionIds.push(verified.subscriptionId);
          }
          break;
        }
        case "customer.subscription.created":case "customer.subscription.updated":case "customer.subscription.deleted":{
          subscriptionIds=[event.data.object.id];break;
        }
        case "invoice.paid":case "invoice.payment_failed":{
          const id=invoiceSubscription(event.data.object);
          if(id)subscriptionIds=[id];
          break;
        }
        case "charge.dispute.created":case "charge.refunded":case "radar.early_fraud_warning.created":{
          needsReview=true;
          const item=event.data.object;
          let payment=objectId(item.payment_intent);
          if(!payment&&"charge" in item){
            const charge=await getStripe().charges.retrieve(objectId(item.charge)!);
            payment=objectId(charge.payment_intent);
          }
          subscriptionIds=await subscriptionIdsForPayment(getStripe(),payment);
          break;
        }
      }
      for(const subscriptionId of subscriptionIds)await recordBillingEvent(event.id,event.type,subscriptionId,event.created,needsReview);
      return res.json({received:true});
    } catch (error) {
      // Verified event processing failed; request retry, never log sensitive payloads.
      console.error("[Stripe] Event processing failed",{id:event.id,eventType:event.type,...billingFailureDetails(error)});
      return res.status(500).json({error:"Event processing failed"});
    }
  });
}
