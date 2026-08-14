import type { Express, Request, Response } from "express";
import express from "express";
import Stripe from "stripe";

function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is not configured for this environment");
  return new Stripe(key);
}

function safeOrigin(origin: string | undefined) {
  return origin && /^https?:\/\//.test(origin) ? origin : "http://localhost:3000";
}

export function isActiveSubscriptionStatus(paymentStatus: string, subscriptionStatus: string | undefined) {
  return paymentStatus === "paid" && (subscriptionStatus === "active" || subscriptionStatus === "trialing");
}

export function checkoutReturnUrls(origin: string, documentId?: number) {
  const documentParam = documentId ? `&document=${documentId}` : "";
  const cancelQuery = new URLSearchParams({ checkout: "cancelled" });
  if (documentId) cancelQuery.set("document", String(documentId));
  return { successUrl: `${origin}/subscription/success?session_id={CHECKOUT_SESSION_ID}${documentParam}`, cancelUrl: `${origin}/upgrade?${cancelQuery.toString()}` };
}

export async function createFlowdocsCheckout(input: { userId: number; email?: string | null; name?: string | null; origin?: string; documentId?: number }) {
  const stripe = getStripe();
  const origin = safeOrigin(input.origin);
  const urls = checkoutReturnUrls(origin, input.documentId);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    payment_method_types: ["card"],
    line_items: [{
      price_data: {
        currency: "usd",
        unit_amount: 1200,
        recurring: { interval: "month" },
        product_data: { name: "Flowdocs Professional", description: "Unlimited signature requests, templates, and completion records." },
      },
      quantity: 1,
    }],
    allow_promotion_codes: true,
    customer_email: input.email ?? undefined,
    client_reference_id: String(input.userId),
    metadata: {
      user_id: String(input.userId),
      customer_email: input.email ?? "",
      customer_name: input.name ?? "",
      document_id: input.documentId ? String(input.documentId) : "",
    },
    success_url: urls.successUrl,
    cancel_url: urls.cancelUrl,
  });
  if (!session.url) throw new Error("Stripe did not return a checkout URL");
  return { url: session.url };
}

export async function getSubscriptionCheckoutStatus(input: { sessionId: string; userId: number }) {
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(input.sessionId, { expand: ["subscription"] });
  if (session.client_reference_id !== String(input.userId) && session.metadata?.user_id !== String(input.userId)) {
    throw new Error("This checkout session does not belong to the current workspace member");
  }
  const subscription = typeof session.subscription === "object" ? session.subscription : null;
  const active = isActiveSubscriptionStatus(session.payment_status, subscription?.status);
  return { active, paymentStatus: session.payment_status, subscriptionStatus: subscription?.status ?? "incomplete" };
}

export function registerStripeWebhook(app: Express) {
  app.post("/api/stripe/webhook", express.raw({ type: "application/json" }), (req: Request, res: Response) => {
    try {
      const signature = req.headers["stripe-signature"];
      const secret = process.env.STRIPE_WEBHOOK_SECRET;
      if (typeof signature !== "string" || !secret) return res.status(400).json({ error: "Missing Stripe webhook signature or secret" });
      const event = getStripe().webhooks.constructEvent(req.body, signature, secret);
      if (event.id.startsWith("evt_test_")) return res.json({ verified: true });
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
