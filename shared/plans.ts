export const KAI_FREE_LIMIT = 3;
export const KAI_LIMITS = {starter: 20, professional: 100, business: 250} as const;
export const PLAN_IDS = ["starter", "professional", "business"] as const;
export type PlanId = typeof PLAN_IDS[number];
export const FLOWDOCS_PLANS = {
  starter: { id: "starter", name: "Starter", price: 9, documents: 10, recipients: 2, audience: "Individuals & freelancers", description: "For occasional agreements and everyday signing.", popular: false },
  professional: { id: "professional", name: "Professional", price: 22, documents: 50, recipients: 5, audience: "Small businesses", description: "For teams and businesses with regular agreement workflows.", popular: true },
  business: { id: "business", name: "Business", price: 35, documents: 150, recipients: 10, audience: "Higher-volume businesses", description: "For businesses managing more documents and recipients.", popular: false },
} as const;
export const PLAN_LIST = PLAN_IDS.map(id => FLOWDOCS_PLANS[id]);
export function isPlanId(value: unknown): value is PlanId { return PLAN_IDS.some(id => id === value); }
export function monthlyUsageWindow(now = new Date()) {
  return { start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)), end: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)) };
}
export function planLimitError(plan: PlanId, sent: number, recipients: number) {
  const p = FLOWDOCS_PLANS[plan];
  if (recipients > p.recipients) return `${p.name} includes up to ${p.recipients} recipients per document. Choose fewer recipients or a higher plan.`;
  if (sent >= p.documents) return `You've reached the ${p.name} limit of ${p.documents} documents sent this calendar month.`;
  return null;
}
