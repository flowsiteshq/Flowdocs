import { describe,expect,it } from "vitest";
import type Stripe from "stripe";
import { payConfigured,payPilot,directCheckoutParams,checkoutMatches } from "./payStripe";
import { nextPayStatus } from "./payWebhook";
import { parseMoney,payItemsSchema,paymentTotal,proposalBody,parsePayReturnContext,paymentReturnState } from "../shared/pay";
describe("FlowDocs Pay sandbox guard",()=>{
  const config={FLOWDOCS_PAY_ENABLED:"true",FLOWDOCS_PAY_MODE:"test",FLOWDOCS_PAY_STRIPE_KEY:"rk_test_fixture",FLOWDOCS_PAY_WEBHOOK_SECRET:"whsec_fixture",FLOWDOCS_PUBLIC_URL:"https://example.com",FLOWDOCS_PAY_PILOT_USER_IDS:"12, 34"};
  it("fails closed unless a separate sandbox key, webhook, mode and explicit flag exist",()=>{
    expect(payConfigured({})).toBe(false);
    expect(payConfigured({...config,FLOWDOCS_PAY_STRIPE_KEY:"rk_live_fixture"})).toBe(false);
    expect(payConfigured({...config,FLOWDOCS_PAY_MODE:"live"})).toBe(false);
    expect(payConfigured({...config,FLOWDOCS_PAY_WEBHOOK_SECRET:""})).toBe(false);
    expect(payConfigured(config)).toBe(true);
    expect(payPilot(12,config)).toBe(true);
    expect(payPilot(13,config)).toBe(false);
  })
});
describe("itemized proposals",()=>{
  const items=[{description:"Website design",quantity:1,unitAmount:49900},{description:"Setup",quantity:2,unitAmount:4900}];
  it("calculates with integer cents and generates matching PDF terms",()=>{
    expect(parseMoney("49.99")).toBe(4999);
    expect(parseMoney("1.999")).toBeNull();
    expect(parseMoney("-1")).toBeNull();
    expect(paymentTotal(items)).toBe(59700);
    expect(proposalBody(items,"Test scope","Test customer")).toContain("$597.00 USD");
    expect(payItemsSchema.safeParse([{description:"Invalid",quantity:10000,unitAmount:100000000}]).success).toBe(false);
  });
  it("creates direct charge Checkout parameters, without platform transfer or fees",()=>{
    const params=directCheckoutParams({documentId:1,payerEmail:"test@example.com",amount:59700,items,origin:"https://example.com"});
    expect(params.mode).toBe("payment");
    expect(params.line_items).toHaveLength(2);
    expect(params.payment_intent_data).not.toHaveProperty("transfer_data");
    expect(params.payment_intent_data).not.toHaveProperty("application_fee_amount");
    expect(params).not.toHaveProperty("payment_method_types");
    expect(params.success_url).not.toContain("token");
    expect(params.success_url).toContain("{CHECKOUT_SESSION_ID}");
  });
});
describe("webhook payment reconciliation",()=>{
  const row={documentId:91,amount:59700,checkoutSessionId:"cs_test_fixture"};
  const session={id:row.checkoutSessionId,livemode:false,mode:"payment",metadata:{flowdocs:"agreement-pay-sandbox",document_id:"91"},client_reference_id:"91",currency:"usd",amount_total:59700} as Stripe.Checkout.Session;
  it("requires exact sandbox session, amount, document, type and currency",()=>{
    expect(checkoutMatches(session,row)).toBe(true);
    expect(checkoutMatches({...session,livemode:true},row)).toBe(false);
    expect(checkoutMatches({...session,amount_total:1},row)).toBe(false);
    expect(checkoutMatches({...session,id:"cs_test_other"},row)).toBe(false);
    expect(checkoutMatches({...session,currency:"eur"},row)).toBe(false);
    expect(checkoutMatches({...session,client_reference_id:"99"},row)).toBe(false);
  });
  it("does not mark an asynchronous pending payment paid, or downgrade a settled or disputed payment",()=>{
    expect(nextPayStatus("unpaid","checkout.session.completed","unpaid")).toBe("processing");
    expect(nextPayStatus("processing","checkout.session.async_payment_succeeded","paid")).toBe("paid");
    expect(nextPayStatus("processing","checkout.session.async_payment_failed","unpaid")).toBe("failed");
    expect(nextPayStatus("paid","checkout.session.expired","unpaid")).toBe("paid");
    expect(nextPayStatus("disputed","checkout.session.completed","paid")).toBe("disputed");
    expect(nextPayStatus("failed","checkout.session.completed","unpaid")).toBe("failed");
  });
});

describe("checkout return screen",()=>{
  const now=1_700_000_000_000,context={token:"a".repeat(32),sessionId:"cs_test_fixture",createdAt:now};
  it("only restores a submitted checkout with matching, current browser context",()=>{
    expect(parsePayReturnContext(JSON.stringify(context),"submitted",context.sessionId,now)).toEqual(context);
    expect(parsePayReturnContext(JSON.stringify(context),"submitted","cs_test_other",now)).toBeNull();
    expect(parsePayReturnContext(JSON.stringify(context),"submitted",null,now)).toBeNull();
    expect(parsePayReturnContext(JSON.stringify(context),"cancelled",null,now)).toEqual(context);
    expect(parsePayReturnContext(JSON.stringify(context),null,null,now)).toBeNull();
    expect(parsePayReturnContext(JSON.stringify(context),"submitted",context.sessionId,now+86400001)).toBeNull();
    expect(parsePayReturnContext(JSON.stringify({...context,token:"https://bad.example/"}),"submitted",context.sessionId,now)).toBeNull();
  });
  it("never treats a redirect alone as payment confirmation",()=>{
    expect(paymentReturnState(undefined,"submitted")).toBe("pending");
    expect(paymentReturnState("unpaid","submitted")).toBe("pending");
    expect(paymentReturnState("processing","submitted")).toBe("pending");
    expect(paymentReturnState("paid","submitted")).toBe("confirmed");
    expect(paymentReturnState("paid","cancelled")).toBe("confirmed");
    expect(paymentReturnState("unpaid","cancelled")).toBe("cancelled");
    expect(paymentReturnState("refunded","submitted")).toBe("review");
    expect(paymentReturnState("failed","submitted")).toBe("failed");
  });
});
