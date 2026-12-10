import Stripe from "stripe";

// Intentionally isolated from STRIPE_SECRET_KEY, which is the production subscription key.
export function payConfigured(env:NodeJS.ProcessEnv=process.env){
  return env.FLOWDOCS_PAY_ENABLED==="true"&&env.FLOWDOCS_PAY_MODE==="test"&&/^(rk|sk)_test_/.test(env.FLOWDOCS_PAY_STRIPE_KEY??"")&&/^whsec_/.test(env.FLOWDOCS_PAY_WEBHOOK_SECRET??"")&&!!env.FLOWDOCS_PUBLIC_URL;
}
export function payPilot(ownerId:number,env:NodeJS.ProcessEnv=process.env){
  return payConfigured(env)&&(env.FLOWDOCS_PAY_PILOT_USER_IDS??"").split(",").map(s=>s.trim()).includes(String(ownerId));
}
export function getPayStripe(){
  if(!payConfigured())throw new Error("FlowDocs Pay sandbox is not configured.");
  return new Stripe(process.env.FLOWDOCS_PAY_STRIPE_KEY!,{timeout:12000,maxNetworkRetries:1});
}
export function payOrigin(){
  const url=new URL(process.env.FLOWDOCS_PUBLIC_URL!);
  if(url.protocol!=="https:"&&url.hostname!=="localhost")throw new Error("Secure public URL required.");
  return url.origin;
}
export async function merchantReady(accountId:string){
  const stripe=getPayStripe();
  const account=await stripe.v2.core.accounts.retrieve(accountId,{include:["configuration.merchant","defaults"]});
  return !account.closed&&account.dashboard==="full"&&account.configuration?.merchant?.applied===true&&account.configuration.merchant.capabilities?.card_payments?.status==="active"&&account.defaults?.responsibilities?.fees_collector==="stripe"&&account.defaults?.responsibilities?.losses_collector==="stripe";
}
export function directCheckoutParams(input:{documentId:number;amount:number;items:import("../shared/pay").PayItem[];payerEmail:string;origin:string}):Stripe.Checkout.SessionCreateParams{
  const marker={flowdocs:"agreement-pay-sandbox",document_id:String(input.documentId)};
  return {mode:"payment",integration_identifier:"flowdocs-pay-cnvbqhst",currency:"usd",line_items:input.items.map(i=>({quantity:i.quantity,price_data:{currency:"usd",unit_amount:i.unitAmount,product_data:{name:i.description}}})),customer_email:input.payerEmail,client_reference_id:String(input.documentId),metadata:marker,payment_intent_data:{metadata:marker},success_url:input.origin+"/pay/return?result=submitted&session_id={CHECKOUT_SESSION_ID}",cancel_url:input.origin+"/pay/return?result=cancelled"};
}
export function checkoutMatches(session:Stripe.Checkout.Session,request:{documentId:number;amount:number;checkoutSessionId:string|null}){
  return session.livemode===false&&session.mode==="payment"&&session.id===request.checkoutSessionId&&session.metadata?.flowdocs==="agreement-pay-sandbox"&&session.metadata.document_id===String(request.documentId)&&session.client_reference_id===String(request.documentId)&&session.currency==="usd"&&session.amount_total===request.amount;
}
