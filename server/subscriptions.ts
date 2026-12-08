import { eq } from "drizzle-orm";
import { subscriptions } from "../drizzle/schema";
import { getDb, countMonthlySends } from "./db";
import { FLOWDOCS_PLANS } from "../shared/plans";
import { getSubscriptionCheckoutStatus, createBillingPortal } from "./stripe";

export async function savedSubscription(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Workspace unavailable");
  return (await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1))[0];
}
export async function rememberSubscription(userId: number, sessionId: string) {
  const verified = await getSubscriptionCheckoutStatus({ sessionId, userId });
  if (verified.active) {
    const db = await getDb();
    if (!db) throw new Error("Workspace unavailable");
    const values = { checkoutSessionId: sessionId, stripeCustomerId: verified.customerId, stripeSubscriptionId: verified.subscriptionId };
    await db.insert(subscriptions).values({ userId, ...values }).onDuplicateKeyUpdate({ set: values });
  }
  return verified;
}
export async function accountSubscriptionStatus(userId: number) {
  const saved = await savedSubscription(userId);
  if (!saved) return { active: false, planId: null, legacy: false, usage: null };
  const status = await getSubscriptionCheckoutStatus({ sessionId: saved.checkoutSessionId, userId });
  const usage = status.active && status.planId && !status.legacy ? { sent: await countMonthlySends(userId), limit: FLOWDOCS_PLANS[status.planId].documents, recipients: FLOWDOCS_PLANS[status.planId].recipients } : null;
  return { ...status, usage };
}
export async function accountBillingPortal(userId: number, origin?: string) {
  const record = await savedSubscription(userId);
  if (!record?.stripeCustomerId) throw new Error("No billing account is connected");
  return createBillingPortal(record.stripeCustomerId, origin);
}
