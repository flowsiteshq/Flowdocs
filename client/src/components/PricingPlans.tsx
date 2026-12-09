import { ArrowRight, Check } from "lucide-react";
import { PLAN_LIST, KAI_LIMITS, type PlanId } from "../../../shared/plans";
import "./pricing-plans.css";

export default function PricingPlans({ onSelect, selected, enabled = true, busy = false, preview = false }: { onSelect: (plan: PlanId) => void; selected?: PlanId; enabled?: boolean; busy?: boolean; preview?: boolean }) {
  return <div className="fd-plan-grid">
    {PLAN_LIST.map(plan => <article key={plan.id} className={`fd-tier ${plan.popular ? "fd-tier-featured" : ""} ${selected === plan.id ? "fd-tier-selected" : ""}`}>
      <div className="fd-tier-top"><span className="fd-tier-label">{plan.name}</span>{plan.popular && <span className="fd-tier-badge">Most popular</span>}</div>
      <span className="fd-tier-audience">{plan.audience}</span>
      <div className="fd-tier-price">${plan.price}<span> / month</span></div>
      <p>{plan.description}</p>
      <button type="button" disabled={!enabled || busy} className={`fd-tier-button ${plan.popular?"fd-tier-button-primary":""}`} onClick={()=>onSelect(plan.id)}>{preview ? "Explore " + plan.name : enabled ? "Choose " + plan.name : "Checkout coming soon"} <ArrowRight size={15}/></button>
      <span className="fd-tier-billing">Billed monthly · No annual contract</span>
      <div className="fd-tier-allowance"><strong>{plan.documents} documents</strong><span>every calendar month</span></div>
      <ul><li><Check size={16}/> Up to {plan.recipients} recipients per document</li><li><Check size={16}/> PDF preparation and e-signatures</li><li><Check size={16}/> Reusable templates</li><li><Check size={16}/> Document tracking and activity history</li><li><Check size={16}/> Signed PDF downloads</li><li><Check size={16}/> {KAI_LIMITS[plan.id]} Kai AI requests per month</li></ul>
    </article>)}
  </div>;
}
