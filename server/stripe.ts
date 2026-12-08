import type { Express, Request, Response } from "express";
import express from "express";
import Stripe from "stripe";
import { FLOWDOCS_PLANS, isPlanId } from "../shared/plans";
import type { PlanId } from "../shared/plans";

function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  const mode = process.env.FLOWDOCS_BILLING_MODE;
  if (!key || (mode !== "test" && mode !== "live") || (mode === "test" && !/^(sk|rk)_test_/.test(key)) || (mode === "live" && !/^(sk|rk)_live_/.test(key))) throw new Error("Stripe billing is not enabled for this environment");
  return new Stripe(key);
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
  const origin = safeOrigin(input.origin);
  const plan = FLOWDOCS_PLANS[input.planId ?? "professional"];
  const urls = checkoutReturnUrls(origin, input.documentId, plan.id);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    payment_method_types: ["card"],
    line_items: [{
      price_data: {
        currency: "usd",
        unit_amount: plan.price * 100,
        recurring: { interval: "month" },
        product_data: { name: "FlowDocs " + plan.name, description: `${plan.documents} new documents per calendar month, up to ${plan.recipients} recipients per document.` },
      },
      quantity: 1,
    }],
    allow_promotion_codes: true,
    customer_email: input.email ?? undefined,
    client_reference_id: String(input.userId),
    metadata: {
      flowdocs: "plans-v2",
      plan_id: plan.id,
      user_id: String(input.userId),
      customer_email: input.email ?? "",
      customer_name: input.name ?? "",
      document_id: input.documentId ? String(input.documentId) : "",
    },
    subscription_data: { metadata: { flowdocs: "plans-v2", plan_id: plan.id, user_id: String(input.userId) } },
    success_url: urls.successUrl,
    cancel_url: urls.cancelUrl,
  });
  if (!session.url) throw new Error("Stripe did not return a checkout URL");
  return { url: session.url };
}

export async function getSubscriptionCheckoutStatus(input: { sessionId: string; userId: number }) {
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(input.sessionId, { expand: ["subscription"] });
  if (session.mode !== "subscription" || !["professional-v1","plans-v2"].includes(session.metadata?.flowdocs ?? "") || session.client_reference_id !== String(input.userId) || session.metadata?.user_id !== String(input.userId)) {
    throw new Error("This checkout session does not belong to the current workspace member");
  }
  const subscription = typeof session.subscription === "object" ? session.subscription : null;
  const legacy = session.metadata?.flowdocs === "professional-v1";
  const candidate = legacy ? "professional" : session.metadata?.plan_id;
  const planId = isPlanId(candidate) ? candidate : null;
  const item = subscription?.items?.data[0];
  const priceMatches = !!planId && !!item && subscription?.items.data.length === 1 && item.quantity === 1 && item.price.currency === "usd" && item.price.recurring?.interval === "month" && item.price.unit_amount === (legacy ? 1200 : FLOWDOCS_PLANS[planId].price * 100);
  const active = priceMatches && isActiveSubscriptionStatus(session.payment_status, subscription?.status);

  return { active, planId, legacy, paymentStatus: session.payment_status, subscriptionStatus: subscription?.status ?? "incomplete", customerId: typeof session.customer === "string" ? session.customer : session.customer?.id ?? null, subscriptionId: subscription?.id ?? null };
}

export async function createBillingPortal(customerId: string, origin?: string) {
  const session = await getStripe().billingPortal.sessions.create({ customer: customerId, return_url: safeOrigin(origin) + "/settings" });
  return { url: session.url };
}

export function registerStripeWebhook(app: Express) {
  app.post("/api/stripe/webhook", express.raw({ type: "application/json" }), async (req: Request, res: Response) => {
    try {
      const signature = req.headers["stripe-signature"];
      const secret = process.env.STRIPE_WEBHOOK_SECRET;
      if (typeof signature !== "string" || !secret) return res.status(400).json({ error: "Missing Stripe webhook signature or secret" });
      const event = getStripe().webhooks.constructEvent(req.body, signature, secret);
      if (event.type === "checkout.session.completed") {
        const session = event.data.object;
        const userId = Number(session.client_reference_id);
        if (Number.isSafeInteger(userId) && userId > 0 && session.mode === "subscription" && ["professional-v1","plans-v2"].includes(session.metadata?.flowdocs ?? "")) {
          const { rememberSubscription } = await import("./subscriptions");
          await rememberSubscription(userId, session.id);
        }
      }
      if (["checkout.session.completed", "invoice.paid", "customer.created"].includes(event.type)) {
        console.info("[Stripe] Received verified event", { id: event.id, type: event.type, created: event.created });
      }
      return res.json({ received: true });
    } catch (error) {
      console.error("[Stripe] Webhook verification failed", error);
      return res.status(400).json({ error: "Webhook verification failed" });
    }
  });
}
