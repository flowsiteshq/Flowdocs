import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
const mocks=vi.hoisted(()=>({create:vi.fn(),retrieve:vi.fn(),portal:vi.fn(),price:vi.fn()}));
vi.mock("stripe",()=>({default:class { checkout={sessions:{create:mocks.create,retrieve:mocks.retrieve}};billingPortal={sessions:{create:mocks.portal}};prices={retrieve:mocks.price};}}));
import {checkoutConfigured,publicBillingEnabled,createFlowdocsCheckout,getSubscriptionCheckoutStatus} from "./stripe";
describe("Stripe catalog checkout",()=>{
 beforeEach(()=>{
  vi.resetAllMocks();
  vi.stubEnv("FLOWDOCS_BILLING_MODE","test");vi.stubEnv("STRIPE_SECRET_KEY","rk_test_placeholder");vi.stubEnv("STRIPE_WEBHOOK_SECRET","whsec_placeholder");vi.stubEnv("STRIPE_PRICE_STARTER","price_starter");vi.stubEnv("STRIPE_PRICE_PROFESSIONAL","price_professional");vi.stubEnv("STRIPE_PRICE_BUSINESS","price_business");vi.stubEnv("FLOWDOCS_PUBLIC_URL","https://myflowdoc.com");
 });
 afterEach(()=>vi.unstubAllEnvs());
 it("requires distinct prices and webhook before enabling checkout; public checkout is live-only",()=>{
  expect(checkoutConfigured()).toBe(true);expect(publicBillingEnabled()).toBe(false);
  vi.stubEnv("FLOWDOCS_BILLING_MODE","live");expect(checkoutConfigured()).toBe(false);
  vi.stubEnv("STRIPE_SECRET_KEY","rk_live_placeholder");expect(publicBillingEnabled()).toBe(true);
  vi.stubEnv("STRIPE_PRICE_STARTER","price_business");expect(publicBillingEnabled()).toBe(false);
 });
 it("selects the fixed recurring catalog price without client amounts or hardcoded payment method types",async()=>{
  mocks.price.mockResolvedValue({active:true,livemode:false,currency:"usd",unit_amount:2200,recurring:{interval:"month",interval_count:1,usage_type:"licensed"}});
  mocks.create.mockResolvedValue({url:"https://checkout.stripe.com/test"});
  await createFlowdocsCheckout({userId:4,planId:"professional",origin:"https://other.test"});
  expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({mode:"subscription",line_items:[{price:"price_professional",quantity:1}],client_reference_id:"4",success_url:expect.stringContaining("https://myflowdoc.com/")}));
  expect(mocks.create.mock.calls[0][0]).not.toHaveProperty("payment_method_types");
  mocks.create.mockClear();mocks.price.mockResolvedValue({active:true,livemode:false,currency:"usd",unit_amount:9999,recurring:{interval:"month",interval_count:1,usage_type:"licensed"}});
  await expect(createFlowdocsCheckout({userId:4,planId:"professional"})).rejects.toThrow("not correctly configured");
  expect(mocks.create).not.toHaveBeenCalled();
 });
 it("uses the current catalog price for plan changes rather than the original checkout plan",async()=>{
  mocks.retrieve.mockResolvedValue({mode:"subscription",metadata:{flowdocs:"plans-v3",plan_id:"starter",user_id:"4"},client_reference_id:"4",payment_status:"paid",customer:"cus_test",subscription:{id:"sub_test",status:"active",items:{data:[{quantity:1,price:{id:"price_business",currency:"usd",unit_amount:3500,recurring:{interval:"month",interval_count:1}}}]}}});
  expect(await getSubscriptionCheckoutStatus({sessionId:"cs_test",userId:4})).toMatchObject({active:true,planId:"business"});
  await expect(getSubscriptionCheckoutStatus({sessionId:"cs_test",userId:5})).rejects.toThrow("does not belong");
  const s=await mocks.retrieve();s.subscription.status="past_due";
  expect(await getSubscriptionCheckoutStatus({sessionId:"cs_test",userId:4})).toMatchObject({active:false});
 });
});
